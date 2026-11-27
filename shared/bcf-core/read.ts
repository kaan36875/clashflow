// Tolerant BCF reader (2.0 / 2.1 / 3.0). Never throws for content problems:
// recoverable issues are reported as warnings. Throws BcfError only when the
// input is not a usable archive at all.
import JSZip from 'jszip';
import {
  BcfError,
  type BcfArchive,
  type BcfCamera,
  type BcfComment,
  type BcfComponent,
  type BcfDocumentReference,
  type BcfHeaderFile,
  type BcfTopic,
  type BcfVersion,
  type BcfViewpoint,
  type BcfVisInfo,
  type BcfWarning,
  type ReadBcfOptions,
  type ReadBcfResult,
  type Vec3,
} from './types';
import { attr, child, children, nodeText, parseXml, text, texts, type XNode } from './xml';
import { isGuid, stableGuid } from './guid';

const DEFAULT_MAX_BYTES = 300 * 1024 * 1024;
const DEFAULT_MAX_ENTRIES = 20_000;

class Budget {
  used = 0;
  constructor(private readonly max: number) {}
  add(n: number): void {
    this.used += n;
    if (this.used > this.max) {
      throw new BcfError('too-large', `Archive expands to more than ${Math.round(this.max / 1048576)} MB.`);
    }
  }
}

function declaredSize(f: JSZip.JSZipObject): number | undefined {
  const d = (f as unknown as { _data?: { uncompressedSize?: unknown } })._data;
  return d && typeof d.uncompressedSize === 'number' ? d.uncompressedSize : undefined;
}

function dirname(path: string): string {
  const i = path.lastIndexOf('/');
  return i < 0 ? '' : path.slice(0, i + 1);
}

function parseBool(v: string | undefined): boolean | undefined {
  if (v === undefined) return undefined;
  const s = v.trim().toLowerCase();
  if (s === 'true' || s === '1') return true;
  if (s === 'false' || s === '0') return false;
  return undefined;
}

class Ctx {
  readonly warnings: BcfWarning[] = [];
  warn(code: BcfWarning['code'], message: string, path?: string): void {
    this.warnings.push(path === undefined ? { code, message } : { code, message, path });
  }
  date(v: string | undefined, path: string, field: string): string | undefined {
    if (v === undefined) return undefined;
    if (Number.isNaN(Date.parse(v))) this.warn('invalid-date', `${field} "${v}" is not a valid date.`, path);
    return v;
  }
  num(v: string | undefined, path: string, field: string): number | undefined {
    if (v === undefined) return undefined;
    const n = Number(v);
    if (!Number.isFinite(n)) {
      this.warn('invalid-number', `${field} "${v}" is not a number.`, path);
      return undefined;
    }
    return n;
  }
}

// ---------------------------------------------------------------------------
// Visualization info (.bcfv)
// ---------------------------------------------------------------------------

function vec(node: XNode | undefined, ctx: Ctx, path: string, field: string): Vec3 | undefined {
  if (!node) return undefined;
  const xyz = ['X', 'Y', 'Z'].map((k) => ctx.num(text(node, k), path, `${field}.${k}`));
  if (xyz.some((n) => n === undefined)) return undefined;
  return xyz as Vec3;
}

function component(node: XNode): BcfComponent {
  const c: BcfComponent = {};
  const g = attr(node, 'IfcGuid');
  if (g) c.ifcGuid = g;
  const os = text(node, 'OriginatingSystem');
  if (os) c.originatingSystem = os;
  const at = text(node, 'AuthoringToolId');
  if (at) c.authoringToolId = at;
  return c;
}

function camera(root: XNode, ctx: Ctx, path: string): BcfCamera | undefined {
  const persp = child(root, 'PerspectiveCamera');
  const ortho = child(root, 'OrthogonalCamera');
  const node = persp ?? ortho;
  if (!node) return undefined;
  const viewPoint = vec(child(node, 'CameraViewPoint'), ctx, path, 'CameraViewPoint');
  const direction = vec(child(node, 'CameraDirection'), ctx, path, 'CameraDirection');
  const up = vec(child(node, 'CameraUpVector'), ctx, path, 'CameraUpVector');
  if (!viewPoint || !direction || !up) {
    ctx.warn('missing-field', 'Camera is incomplete and was ignored.', path);
    return undefined;
  }
  const cam: BcfCamera = { type: persp ? 'perspective' : 'orthogonal', viewPoint, direction, up };
  const fov = ctx.num(text(node, 'FieldOfView'), path, 'FieldOfView');
  if (persp && fov !== undefined) cam.fov = fov;
  const scale = ctx.num(text(node, 'ViewToWorldScale'), path, 'ViewToWorldScale');
  if (!persp && scale !== undefined) cam.viewToWorldScale = scale;
  const ar = ctx.num(text(node, 'AspectRatio'), path, 'AspectRatio');
  if (ar !== undefined) cam.aspectRatio = ar;
  return cam;
}

function parseVisInfo(xml: string, ctx: Ctx, path: string): BcfVisInfo | undefined {
  let doc: XNode;
  try {
    doc = parseXml(xml);
  } catch (e) {
    ctx.warn('parse-error', `Viewpoint XML could not be parsed: ${(e as Error).message}`, path);
    return undefined;
  }
  const root = child(doc, 'VisualizationInfo');
  if (!root) {
    ctx.warn('unexpected-structure', 'Viewpoint file has no VisualizationInfo root.', path);
    return undefined;
  }
  const comps = child(root, 'Components');
  const vis: BcfVisInfo = {
    components: { selection: [], visibility: { defaultVisibility: true, exceptions: [] }, coloring: [] },
    lines: [],
    clippingPlanes: [],
  };
  const g = attr(root, 'Guid');
  if (g) vis.guid = g;
  if (comps) {
    const hints = child(comps, 'ViewSetupHints') ?? child(child(comps, 'Visibility'), 'ViewSetupHints');
    if (hints) {
      vis.components.viewSetupHints = {};
      const sv = parseBool(attr(hints, 'SpacesVisible'));
      if (sv !== undefined) vis.components.viewSetupHints.spacesVisible = sv;
      const sbv = parseBool(attr(hints, 'SpaceBoundariesVisible'));
      if (sbv !== undefined) vis.components.viewSetupHints.spaceBoundariesVisible = sbv;
      const ov = parseBool(attr(hints, 'OpeningsVisible'));
      if (ov !== undefined) vis.components.viewSetupHints.openingsVisible = ov;
    }
    const selection = child(comps, 'Selection');
    const visibility = child(comps, 'Visibility');
    if (selection || visibility || child(comps, 'Coloring')) {
      // BCF 2.1 / 3.0
      vis.components.selection = children(selection, 'Component').map(component);
      vis.components.visibility.defaultVisibility = parseBool(attr(visibility, 'DefaultVisibility')) ?? false;
      vis.components.visibility.exceptions = children(child(visibility, 'Exceptions'), 'Component').map(component);
      vis.components.coloring = children(child(comps, 'Coloring'), 'Color').map((c) => ({
        color: attr(c, 'Color') ?? 'FFFF0000',
        components: children(c, 'Component').map(component),
      }));
    } else {
      // BCF 2.0: flat <Component Selected="" Visible="" Color="">
      for (const c of children(comps, 'Component')) {
        const comp = component(c);
        if (parseBool(attr(c, 'Selected'))) vis.components.selection.push(comp);
        if (parseBool(attr(c, 'Visible')) === false) vis.components.visibility.exceptions.push(comp);
        const color = attr(c, 'Color');
        if (color) vis.components.coloring.push({ color, components: [comp] });
      }
      vis.components.visibility.defaultVisibility = true;
    }
  }
  const cam = camera(root, ctx, path);
  if (cam) vis.camera = cam;
  for (const l of children(child(root, 'Lines'), 'Line')) {
    const start = vec(child(l, 'StartPoint'), ctx, path, 'Line.StartPoint');
    const end = vec(child(l, 'EndPoint'), ctx, path, 'Line.EndPoint');
    if (start && end) vis.lines.push({ start, end });
  }
  for (const p of children(child(root, 'ClippingPlanes'), 'ClippingPlane')) {
    const location = vec(child(p, 'Location'), ctx, path, 'ClippingPlane.Location');
    const direction = vec(child(p, 'Direction'), ctx, path, 'ClippingPlane.Direction');
    if (location && direction) vis.clippingPlanes.push({ location, direction });
  }
  return vis;
}

/** Parses a standalone .bcfv document (used by the export flow). */
export function readVisInfo(xml: string): { visinfo?: BcfVisInfo; warnings: BcfWarning[] } {
  const ctx = new Ctx();
  const visinfo = parseVisInfo(xml, ctx, 'viewpoint.bcfv');
  return visinfo ? { visinfo, warnings: ctx.warnings } : { warnings: ctx.warnings };
}

// ---------------------------------------------------------------------------
// Markup
// ---------------------------------------------------------------------------

/** Children of either `<Wrapper><Item/></Wrapper>` (3.0) or repeated `<Item/>` (2.x). */
function listOf(parent: XNode | undefined, wrapper: string, item: string): XNode[] {
  const wrapped = child(parent, wrapper);
  const inWrapper = wrapped ? children(wrapped, item) : [];
  return inWrapper.length > 0 ? inWrapper : children(parent, item);
}

function headerFiles(root: XNode): BcfHeaderFile[] {
  const header = child(root, 'Header');
  if (!header) return [];
  return listOf(header, 'Files', 'File').map((f) => {
    const hf: BcfHeaderFile = {};
    const p = attr(f, 'IfcProject');
    if (p) hf.ifcProject = p;
    const s = attr(f, 'IfcSpatialStructureElement');
    if (s) hf.ifcSpatialStructureElement = s;
    const ext = parseBool(attr(f, 'isExternal') ?? attr(f, 'IsExternal'));
    if (ext !== undefined) hf.isExternal = ext;
    const fn = text(f, 'Filename');
    if (fn) hf.filename = fn;
    const d = text(f, 'Date');
    if (d) hf.date = d;
    const r = text(f, 'Reference');
    if (r) hf.reference = r;
    return hf;
  });
}

interface TopicFolder {
  folder: string;
  markupPath: string;
}

async function readTopic(
  zip: JSZip,
  tf: TopicFolder,
  version: BcfVersion,
  ctx: Ctx,
  budget: Budget,
  opts: Required<ReadBcfOptions>,
  folderFiles: Map<string, JSZip.JSZipObject>,
): Promise<BcfTopic | undefined> {
  const markupFile = zip.file(tf.markupPath);
  if (!markupFile) return undefined;
  const xml = await markupFile.async('string');
  budget.add(xml.length);
  let doc: XNode;
  try {
    doc = parseXml(xml);
  } catch (e) {
    ctx.warn('parse-error', `markup.bcf could not be parsed: ${(e as Error).message}`, tf.markupPath);
    return undefined;
  }
  const root = child(doc, 'Markup');
  const t = child(root, 'Topic');
  if (!root || !t) {
    ctx.warn('unexpected-structure', 'markup.bcf has no Markup/Topic element.', tf.markupPath);
    return undefined;
  }
  const path = tf.markupPath;
  const folderName = tf.folder.replace(/\/$/, '').split('/').pop() ?? '';

  let guid = attr(t, 'Guid');
  if (!isGuid(guid)) {
    if (isGuid(folderName)) guid = folderName;
    else {
      ctx.warn('invalid-guid', `Topic GUID "${guid ?? ''}" is not a valid GUID; a stable one was derived.`, path);
      guid = guid ?? stableGuid(`topic:${tf.folder}`);
    }
  }

  let title = text(t, 'Title');
  if (!title) {
    ctx.warn('missing-field', 'Topic has no title.', path);
    title = 'Untitled BCF topic';
  }

  const topic: BcfTopic = {
    guid,
    title,
    labels: [],
    referenceLinks: listOf(t, 'ReferenceLinks', 'ReferenceLink').map(nodeText).filter((s): s is string => !!s),
    headerFiles: headerFiles(root),
    documentReferences: [],
    relatedTopics: [],
    comments: [],
    viewpoints: [],
  };
  const set = <K extends keyof BcfTopic>(k: K, v: BcfTopic[K] | undefined): void => {
    if (v !== undefined) topic[k] = v;
  };
  set('description', text(t, 'Description'));
  set('topicType', attr(t, 'TopicType') ?? text(t, 'TopicType'));
  set('topicStatus', attr(t, 'TopicStatus') ?? text(t, 'TopicStatus'));
  set('priority', text(t, 'Priority'));
  set('index', ctx.num(text(t, 'Index'), path, 'Index'));
  set('assignedTo', text(t, 'AssignedTo'));
  set('dueDate', ctx.date(text(t, 'DueDate'), path, 'DueDate'));
  set('stage', text(t, 'Stage'));
  set('creationDate', ctx.date(text(t, 'CreationDate'), path, 'CreationDate'));
  set('creationAuthor', text(t, 'CreationAuthor'));
  set('modifiedDate', ctx.date(text(t, 'ModifiedDate'), path, 'ModifiedDate'));
  set('modifiedAuthor', text(t, 'ModifiedAuthor'));
  set('serverAssignedId', attr(t, 'ServerAssignedId') ?? text(t, 'ServerAssignedId'));
  if (!topic.creationDate) ctx.warn('missing-field', 'Topic has no CreationDate.', path);

  // Labels: 2.1 repeats <Labels>, 3.0 wraps <Labels><Label/></Labels>
  const wrappedLabels = children(child(t, 'Labels'), 'Label');
  topic.labels =
    wrappedLabels.length > 0
      ? wrappedLabels.map(nodeText).filter((s): s is string => !!s)
      : texts(t, 'Labels');

  const snippet = child(t, 'BimSnippet');
  if (snippet) {
    const reference = text(snippet, 'Reference');
    const referenceSchema = text(snippet, 'ReferenceSchema');
    if (reference && referenceSchema) {
      topic.bimSnippet = { snippetType: attr(snippet, 'SnippetType') ?? 'unknown', reference, referenceSchema };
      const ext = parseBool(attr(snippet, 'isExternal') ?? attr(snippet, 'IsExternal'));
      if (ext !== undefined) topic.bimSnippet.isExternal = ext;
    }
  }

  topic.documentReferences = listOf(t, 'DocumentReferences', 'DocumentReference').map((d) => {
    const ref: BcfDocumentReference = {};
    const g = attr(d, 'Guid');
    if (g) ref.guid = g;
    const ext = parseBool(attr(d, 'isExternal') ?? attr(d, 'IsExternal'));
    if (ext !== undefined) ref.isExternal = ext;
    const rd = text(d, 'ReferencedDocument') ?? text(d, 'Url');
    if (rd) ref.referencedDocument = rd;
    const dg = text(d, 'DocumentGuid');
    if (dg) ref.documentGuid = dg;
    const desc = text(d, 'Description');
    if (desc) ref.description = desc;
    return ref;
  });

  topic.relatedTopics = listOf(t, 'RelatedTopics', 'RelatedTopic')
    .map((r) => attr(r, 'Guid'))
    .filter((g): g is string => !!g);

  // Comments: 2.x at Markup level, 3.0 inside Topic/Comments
  const commentNodes = version === '3.0' || child(t, 'Comments') ? listOf(t, 'Comments', 'Comment') : [];
  const allComments = commentNodes.length > 0 ? commentNodes : children(root, 'Comment');
  allComments.forEach((c, i) => {
    let cg = attr(c, 'Guid');
    if (!isGuid(cg)) {
      ctx.warn('invalid-guid', `Comment ${i + 1} has no valid GUID; a stable one was derived.`, path);
      cg = cg ?? stableGuid(`comment:${guid}:${i}`);
    }
    const body = text(c, 'Comment') ?? '';
    const comment: BcfComment = {
      guid: cg,
      date: ctx.date(text(c, 'Date'), path, 'Comment.Date') ?? '',
      author: text(c, 'Author') ?? '',
      comment: body,
    };
    const vp = attr(child(c, 'Viewpoint'), 'Guid');
    if (vp) comment.viewpointGuid = vp;
    const md = ctx.date(text(c, 'ModifiedDate'), path, 'Comment.ModifiedDate');
    if (md) comment.modifiedDate = md;
    const ma = text(c, 'ModifiedAuthor');
    if (ma) comment.modifiedAuthor = ma;
    topic.comments.push(comment);
  });

  // Viewpoints: 2.x <Viewpoints Guid> at Markup level, 3.0 Topic/Viewpoints/ViewPoint
  const vp3 = children(child(t, 'Viewpoints'), 'ViewPoint');
  const vpNodes = vp3.length > 0 ? vp3 : children(root, 'Viewpoints');
  const fileIn = (name: string | undefined): JSZip.JSZipObject | undefined => {
    if (!name) return undefined;
    const clean = name.replace(/^\.?\//, '');
    return folderFiles.get(clean.toLowerCase());
  };
  const used = new Set<string>();
  const loadViewpoint = async (
    vpGuid: string,
    bcfvName: string | undefined,
    snapName: string | undefined,
    index: number | undefined,
  ): Promise<BcfViewpoint> => {
    const vp: BcfViewpoint = { guid: vpGuid };
    if (index !== undefined) vp.index = index;
    const bcfv = fileIn(bcfvName);
    if (bcfvName) {
      if (bcfv) {
        vp.viewpointFile = bcfv.name.slice(tf.folder.length);
        used.add(bcfv.name.toLowerCase());
        const vxml = await bcfv.async('string');
        budget.add(vxml.length);
        const vis = parseVisInfo(vxml, ctx, bcfv.name);
        if (vis) vp.visinfo = vis;
      } else ctx.warn('missing-file', `Viewpoint file "${bcfvName}" is missing.`, path);
    }
    const snap = fileIn(snapName);
    if (snapName) {
      if (snap) {
        vp.snapshotFile = snap.name.slice(tf.folder.length);
        used.add(snap.name.toLowerCase());
        if (opts.loadSnapshots) {
          const bytes = await snap.async('uint8array');
          budget.add(bytes.byteLength);
          vp.snapshot = bytes;
        }
      } else ctx.warn('missing-file', `Snapshot "${snapName}" is missing.`, path);
    }
    return vp;
  };

  for (const [i, v] of vpNodes.entries()) {
    let vg = attr(v, 'Guid');
    if (!isGuid(vg)) {
      ctx.warn('invalid-guid', `Viewpoint ${i + 1} has no valid GUID; a stable one was derived.`, path);
      vg = vg ?? stableGuid(`viewpoint:${guid}:${i}`);
    }
    topic.viewpoints.push(
      await loadViewpoint(vg, text(v, 'Viewpoint'), text(v, 'Snapshot'), ctx.num(text(v, 'Index'), path, 'Viewpoint.Index')),
    );
  }

  // BCF 2.0 style: default viewpoint.bcfv / snapshot.png without a markup reference
  if (topic.viewpoints.length === 0) {
    const defBcfv = fileIn('viewpoint.bcfv') ? 'viewpoint.bcfv' : undefined;
    const defSnap = fileIn('snapshot.png') ? 'snapshot.png' : fileIn('snapshot.jpg') ? 'snapshot.jpg' : undefined;
    if (defBcfv || defSnap) {
      const vp = await loadViewpoint(stableGuid(`viewpoint:${guid}:default`), defBcfv, defSnap, undefined);
      if (vp.visinfo?.guid && isGuid(vp.visinfo.guid)) vp.guid = vp.visinfo.guid;
      topic.viewpoints.push(vp);
    }
  }
  return topic;
}

function detectVersion(versionXml: string | undefined, ctx: Ctx): BcfVersion | undefined {
  if (versionXml === undefined) return undefined;
  try {
    const doc = parseXml(versionXml);
    const v = child(doc, 'Version');
    const id = attr(v, 'VersionId') ?? text(v, 'DetailedVersion');
    if (id?.startsWith('3')) return '3.0';
    if (id?.startsWith('2.1')) return '2.1';
    if (id?.startsWith('2')) return '2.0';
    ctx.warn('unknown-version', `Unknown BCF version "${id ?? ''}"; reading as 2.1.`, 'bcf.version');
    return '2.1';
  } catch (e) {
    ctx.warn('parse-error', `bcf.version could not be parsed: ${(e as Error).message}`, 'bcf.version');
    return undefined;
  }
}

function guessVersion(sampleMarkup: string | undefined): BcfVersion {
  if (!sampleMarkup) return '2.1';
  try {
    const t = child(child(parseXml(sampleMarkup), 'Markup'), 'Topic');
    if (child(t, 'Comments') || children(child(t, 'Viewpoints'), 'ViewPoint').length > 0) return '3.0';
  } catch {
    /* fall through */
  }
  return '2.1';
}

export async function readBcf(data: ArrayBuffer | Uint8Array, options: ReadBcfOptions = {}): Promise<ReadBcfResult> {
  const opts: Required<ReadBcfOptions> = {
    maxUncompressedBytes: options.maxUncompressedBytes ?? DEFAULT_MAX_BYTES,
    maxEntries: options.maxEntries ?? DEFAULT_MAX_ENTRIES,
    loadSnapshots: options.loadSnapshots ?? true,
  };
  const ctx = new Ctx();
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new BcfError('not-a-zip', 'The file is not a valid ZIP archive. BCF files (.bcf / .bcfzip) are ZIP archives.');
  }
  const entries = Object.values(zip.files).filter((f) => !f.dir);
  if (entries.length === 0) throw new BcfError('empty', 'The archive is empty.');
  if (entries.length > opts.maxEntries) {
    throw new BcfError('too-many-entries', `The archive has ${entries.length} files (limit ${opts.maxEntries}).`);
  }
  const declared = entries.reduce((sum, f) => sum + (declaredSize(f) ?? 0), 0);
  if (declared > opts.maxUncompressedBytes) {
    throw new BcfError('too-large', `The archive expands to ${Math.round(declared / 1048576)} MB, which is above the limit.`);
  }
  const budget = new Budget(opts.maxUncompressedBytes);

  const markupEntries = entries.filter((f) => /(^|\/)markup\.bcf$/i.test(f.name));
  const versionEntry = entries.find((f) => /(^|\/)bcf\.version$/i.test(f.name));
  if (markupEntries.length === 0 && !versionEntry) {
    throw new BcfError('not-bcf', 'This ZIP does not contain BCF topics (no markup.bcf or bcf.version found).');
  }

  // The archive root is wherever bcf.version lives; otherwise the parent of the topic folders.
  const base = versionEntry
    ? dirname(versionEntry.name)
    : (() => {
        const first = markupEntries[0];
        const topicDir = first ? dirname(first.name) : '';
        return dirname(topicDir.replace(/\/$/, ''));
      })();

  const versionXml = versionEntry ? await versionEntry.async('string') : undefined;
  let version = detectVersion(versionXml, ctx);
  if (!version) {
    if (!versionEntry) ctx.warn('missing-version', 'bcf.version is missing; version was guessed from the content.');
    const firstMarkup = markupEntries[0];
    version = guessVersion(firstMarkup ? await firstMarkup.async('string') : undefined);
  }

  const archive: BcfArchive = { version, topics: [] };

  const projectEntry = entries.find((f) => f.name.toLowerCase() === `${base}project.bcfp`.toLowerCase());
  if (projectEntry) {
    try {
      const pdoc = parseXml(await projectEntry.async('string'));
      const pnode = child(child(pdoc, 'ProjectExtension') ?? child(pdoc, 'ProjectInfo'), 'Project');
      const pid = attr(pnode, 'ProjectId');
      if (pid) {
        archive.project = { id: pid };
        const name = text(pnode, 'Name');
        if (name) archive.project.name = name;
      }
    } catch (e) {
      ctx.warn('parse-error', `project.bcfp could not be parsed: ${(e as Error).message}`, 'project.bcfp');
    }
  }

  // Index files per folder (lower-cased relative names) for case-insensitive lookups.
  const byFolder = new Map<string, Map<string, JSZip.JSZipObject>>();
  for (const f of entries) {
    const d = dirname(f.name);
    let m = byFolder.get(d);
    if (!m) byFolder.set(d, (m = new Map()));
    m.set(f.name.slice(d.length).toLowerCase(), f);
  }

  const seen = new Set<string>();
  const folders = markupEntries
    .map((f) => ({ folder: dirname(f.name), markupPath: f.name }))
    .sort((a, b) => a.folder.localeCompare(b.folder));
  for (const tf of folders) {
    const topic = await readTopic(zip, tf, version, ctx, budget, opts, byFolder.get(tf.folder) ?? new Map());
    if (!topic) continue;
    if (seen.has(topic.guid.toLowerCase())) {
      ctx.warn('duplicate-topic', `Topic ${topic.guid} appears more than once; the duplicate was skipped.`, tf.markupPath);
      continue;
    }
    seen.add(topic.guid.toLowerCase());
    archive.topics.push(topic);
  }
  // Keep a deterministic order: BCF Index if present, then creation date, then title.
  archive.topics.sort(
    (a, b) =>
      (a.index ?? Number.MAX_SAFE_INTEGER) - (b.index ?? Number.MAX_SAFE_INTEGER) ||
      (a.creationDate ?? '').localeCompare(b.creationDate ?? '') ||
      a.title.localeCompare(b.title),
  );
  return { archive, warnings: ctx.warnings };
}
