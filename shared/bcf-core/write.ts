// BCF 2.1 writer. Element order follows the buildingSMART BCF 2.1 XSDs
// (markup.xsd, visinfo.xsd, version.xsd, project.xsd) because the schemas use
// xs:sequence and many tools validate strictly.
import JSZip from 'jszip';
import type { BcfArchive, BcfComponent, BcfTopic, BcfViewpoint, BcfVisInfo, Vec3 } from './types';
import { h, opt, serializeXml, type XmlEl } from './xml';

const DATE_TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/;

/** Normalises a date string to xs:dateTime. Returns undefined when unparseable. */
export function toXsDateTime(value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (DATE_TIME_RE.test(value)) return value;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? undefined : new Date(ms).toISOString();
}

function num(n: number): string {
  // Avoid "-0" and keep full precision.
  return Object.is(n, -0) ? '0' : String(n);
}

/** BCF 2.1 requires upper-case RGB/ARGB hex without "#". */
export function bcf21Color(color: string): string {
  const hex = color.replace(/^#/, '').toUpperCase();
  return /^[0-9A-F]{6}([0-9A-F]{2})?$/.test(hex) ? hex : 'FFFF0000';
}

function point(name: string, v: Vec3): XmlEl {
  return h(name, {}, h('X', {}, num(v[0])), h('Y', {}, num(v[1])), h('Z', {}, num(v[2])));
}

function componentEl(c: BcfComponent): XmlEl {
  return h(
    'Component',
    { IfcGuid: c.ifcGuid },
    opt('OriginatingSystem', c.originatingSystem),
    opt('AuthoringToolId', c.authoringToolId),
  );
}

export function visInfoXml21(vpGuid: string, vis: BcfVisInfo | undefined): string {
  const root = h('VisualizationInfo', {
    'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance',
    'xmlns:xsd': 'http://www.w3.org/2001/XMLSchema',
    Guid: vpGuid,
  });
  if (vis) {
    const c = vis.components;
    const hints = c.viewSetupHints;
    root.children.push(
      h(
        'Components',
        {},
        hints
          ? h('ViewSetupHints', {
              SpacesVisible: hints.spacesVisible,
              SpaceBoundariesVisible: hints.spaceBoundariesVisible,
              OpeningsVisible: hints.openingsVisible,
            })
          : undefined,
        c.selection.length > 0 ? h('Selection', {}, c.selection.map(componentEl)) : undefined,
        h(
          'Visibility',
          { DefaultVisibility: c.visibility.defaultVisibility },
          c.visibility.exceptions.length > 0 ? h('Exceptions', {}, c.visibility.exceptions.map(componentEl)) : undefined,
        ),
        c.coloring.some((col) => col.components.length > 0)
          ? h(
              'Coloring',
              {},
              c.coloring
                .filter((col) => col.components.length > 0)
                .map((col) => h('Color', { Color: bcf21Color(col.color) }, col.components.map(componentEl))),
            )
          : undefined,
      ),
    );
    const cam = vis.camera;
    if (cam?.type === 'orthogonal') {
      root.children.push(
        h(
          'OrthogonalCamera',
          {},
          point('CameraViewPoint', cam.viewPoint),
          point('CameraDirection', cam.direction),
          point('CameraUpVector', cam.up),
          h('ViewToWorldScale', {}, num(cam.viewToWorldScale ?? 1)),
        ),
      );
    } else if (cam) {
      root.children.push(
        h(
          'PerspectiveCamera',
          {},
          point('CameraViewPoint', cam.viewPoint),
          point('CameraDirection', cam.direction),
          point('CameraUpVector', cam.up),
          h('FieldOfView', {}, num(cam.fov ?? 60)),
        ),
      );
    }
    if (vis.lines.length > 0) {
      root.children.push(h('Lines', {}, vis.lines.map((l) => h('Line', {}, point('StartPoint', l.start), point('EndPoint', l.end)))));
    }
    if (vis.clippingPlanes.length > 0) {
      root.children.push(
        h(
          'ClippingPlanes',
          {},
          vis.clippingPlanes.map((p) => h('ClippingPlane', {}, point('Location', p.location), point('Direction', p.direction))),
        ),
      );
    }
  }
  return serializeXml(root);
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 2 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

const SAFE_NAME = /^[A-Za-z0-9._-]{1,120}$/;

interface PlannedViewpoint {
  vp: BcfViewpoint;
  bcfvName: string;
  snapName?: string;
}

function planViewpointFiles(topic: BcfTopic): PlannedViewpoint[] {
  const taken = new Set<string>(['markup.bcf']);
  const unique = (preferred: string | undefined, fallback: string): string => {
    let name = preferred && SAFE_NAME.test(preferred) ? preferred : fallback;
    if (taken.has(name.toLowerCase())) name = fallback;
    let n = 1;
    const dot = name.lastIndexOf('.');
    while (taken.has(name.toLowerCase())) name = `${name.slice(0, dot)}_${n++}${name.slice(dot)}`;
    taken.add(name.toLowerCase());
    return name;
  };
  return topic.viewpoints.map((vp) => {
    const bcfvName = unique(vp.viewpointFile, `${vp.guid}.bcfv`);
    const planned: PlannedViewpoint = { vp, bcfvName };
    if (vp.snapshot && vp.snapshot.byteLength > 0) {
      const ext = isJpeg(vp.snapshot) ? 'jpg' : 'png';
      const preferred = vp.snapshotFile && vp.snapshotFile.toLowerCase().endsWith(`.${ext === 'jpg' ? 'jpg' : 'png'}`) ? vp.snapshotFile : undefined;
      planned.snapName = unique(preferred, `${vp.guid}.${ext}`);
    }
    return planned;
  });
}

export function markupXml21(topic: BcfTopic, planned: PlannedViewpoint[]): string {
  const root = h('Markup', {
    'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance',
    'xmlns:xsd': 'http://www.w3.org/2001/XMLSchema',
  });
  if (topic.headerFiles.length > 0) {
    root.children.push(
      h(
        'Header',
        {},
        topic.headerFiles.map((f) =>
          h(
            'File',
            { IfcProject: f.ifcProject, IfcSpatialStructureElement: f.ifcSpatialStructureElement, isExternal: f.isExternal },
            opt('Filename', f.filename),
            opt('Date', toXsDateTime(f.date)),
            opt('Reference', f.reference),
          ),
        ),
      ),
    );
  }
  root.children.push(
    h(
      'Topic',
      { Guid: topic.guid, TopicType: topic.topicType, TopicStatus: topic.topicStatus },
      topic.referenceLinks.map((l) => h('ReferenceLink', {}, l)),
      h('Title', {}, topic.title),
      opt('Priority', topic.priority),
      opt('Index', topic.index),
      topic.labels.map((l) => h('Labels', {}, l)),
      h('CreationDate', {}, toXsDateTime(topic.creationDate) ?? new Date().toISOString()),
      h('CreationAuthor', {}, topic.creationAuthor ?? 'unknown'),
      opt('ModifiedDate', toXsDateTime(topic.modifiedDate)),
      opt('ModifiedAuthor', topic.modifiedAuthor),
      opt('DueDate', toXsDateTime(topic.dueDate)),
      opt('AssignedTo', topic.assignedTo),
      opt('Stage', topic.stage),
      opt('Description', topic.description),
      topic.bimSnippet
        ? h(
            'BimSnippet',
            { SnippetType: topic.bimSnippet.snippetType, isExternal: topic.bimSnippet.isExternal },
            h('Reference', {}, topic.bimSnippet.reference),
            h('ReferenceSchema', {}, topic.bimSnippet.referenceSchema),
          )
        : undefined,
      topic.documentReferences.map((d) =>
        h(
          'DocumentReference',
          { Guid: d.guid, isExternal: d.isExternal },
          opt('ReferencedDocument', d.referencedDocument ?? d.documentGuid),
          opt('Description', d.description),
        ),
      ),
      topic.relatedTopics.map((g) => h('RelatedTopic', { Guid: g })),
    ),
  );
  const knownVp = new Set(planned.map((p) => p.vp.guid));
  for (const c of topic.comments) {
    root.children.push(
      h(
        'Comment',
        { Guid: c.guid },
        h('Date', {}, toXsDateTime(c.date) ?? new Date().toISOString()),
        h('Author', {}, c.author || 'unknown'),
        h('Comment', {}, c.comment),
        c.viewpointGuid && knownVp.has(c.viewpointGuid) ? h('Viewpoint', { Guid: c.viewpointGuid }) : undefined,
        opt('ModifiedDate', toXsDateTime(c.modifiedDate)),
        opt('ModifiedAuthor', c.modifiedAuthor),
      ),
    );
  }
  for (const p of planned) {
    root.children.push(
      h('Viewpoints', { Guid: p.vp.guid }, h('Viewpoint', {}, p.bcfvName), opt('Snapshot', p.snapName), opt('Index', p.vp.index)),
    );
  }
  return serializeXml(root);
}

export function versionXml21(): string {
  return serializeXml(
    h(
      'Version',
      { 'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance', 'xmlns:xsd': 'http://www.w3.org/2001/XMLSchema', VersionId: '2.1' },
      h('DetailedVersion', {}, '2.1'),
    ),
  );
}

export function projectXml21(archive: BcfArchive): string {
  return serializeXml(
    h(
      'ProjectExtension',
      { 'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance', 'xmlns:xsd': 'http://www.w3.org/2001/XMLSchema' },
      archive.project ? h('Project', { ProjectId: archive.project.id }, opt('Name', archive.project.name)) : undefined,
      h('ExtensionSchema', {}),
    ),
  );
}

/** Builds the in-memory file map of a BCF 2.1 archive (path → content). */
export function buildBcf21Files(archive: BcfArchive): Map<string, string | Uint8Array> {
  const files = new Map<string, string | Uint8Array>();
  files.set('bcf.version', versionXml21());
  files.set('project.bcfp', projectXml21(archive));
  for (const topic of archive.topics) {
    const planned = planViewpointFiles(topic);
    files.set(`${topic.guid}/markup.bcf`, markupXml21(topic, planned));
    for (const p of planned) {
      files.set(`${topic.guid}/${p.bcfvName}`, visInfoXml21(p.vp.guid, p.vp.visinfo));
      if (p.snapName && p.vp.snapshot) files.set(`${topic.guid}/${p.snapName}`, p.vp.snapshot);
    }
  }
  return files;
}

/** Serialises an archive as a BCF 2.1 .bcfzip. GUIDs are preserved. */
export async function writeBcf21(archive: BcfArchive): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const [path, content] of buildBcf21Files(archive)) zip.file(path, content);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
