import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { validateXML } from 'xmllint-wasm';
import { BcfError, readBcf, readVisInfo, writeBcf21, buildBcf21Files, stableGuid, isGuid, toXsDateTime } from '../shared/bcf-core';
import type { BcfArchive } from '../shared/bcf-core';
import { demo, fixture, listFixtures, xsd } from './helpers';

/** Strips binary snapshots so archives can be compared structurally. */
function comparable(a: BcfArchive): unknown {
  return {
    ...a,
    topics: a.topics.map((t) => ({
      ...t,
      // Required in BCF 2.1: the writer fills a placeholder when the source omits it.
      creationAuthor: t.creationAuthor ?? 'unknown',
      // 3.0-only field, not representable in 2.1.
      serverAssignedId: undefined,
      viewpoints: t.viewpoints.map(({ snapshot, viewpointFile: _vf, snapshotFile: _sf, ...vp }) => ({
        ...vp,
        visinfo: vp.visinfo && {
          ...vp.visinfo,
          // AspectRatio is BCF 3.0 only; colours are upper-cased for 2.1.
          camera: vp.visinfo.camera && { ...vp.visinfo.camera, aspectRatio: undefined },
          components: {
            ...vp.visinfo.components,
            coloring: vp.visinfo.components.coloring.map((c) => ({ ...c, color: c.color.toUpperCase() })),
          },
        },
        snapshotBytes: snapshot?.byteLength ?? 0,
      })),
    })),
  };
}

describe('readBcf: buildingSMART test cases', () => {
  for (const file of listFixtures('buildingsmart')) {
    it(`reads ${file}`, async () => {
      const { archive, warnings } = await readBcf(fixture('buildingsmart', file));
      expect(archive.topics.length).toBeGreaterThan(0);
      for (const t of archive.topics) {
        expect(isGuid(t.guid)).toBe(true);
        expect(t.title.length).toBeGreaterThan(0);
      }
      expect(warnings.filter((w) => w.code === 'parse-error')).toEqual([]);
      expect({ version: archive.version, topics: archive.topics.length, warnings: warnings.map((w) => w.code) }).toMatchSnapshot();
    });
  }

  it('reads the maximum-information case with labels, comments, references and snippets', async () => {
    const { archive } = await readBcf(fixture('buildingsmart', 'v21-maximum-information.bcf'));
    const rich = archive.topics.find((t) => t.comments.length > 0);
    expect(rich).toBeDefined();
    expect(rich!.labels.length).toBeGreaterThan(0);
    expect(rich!.documentReferences.length + rich!.relatedTopics.length + rich!.referenceLinks.length).toBeGreaterThan(0);
    expect(archive.topics.some((t) => t.bimSnippet)).toBe(true);
    expect(archive.project?.id).toBeTruthy();
  });

  it('parses perspective and orthogonal cameras', async () => {
    const p = await readBcf(fixture('buildingsmart', 'v21-perspective-camera.bcf'));
    const o = await readBcf(fixture('buildingsmart', 'v21-orthogonal-camera.bcf'));
    const pc = p.archive.topics[0]!.viewpoints[0]!.visinfo!.camera!;
    const oc = o.archive.topics[0]!.viewpoints[0]!.visinfo!.camera!;
    expect(pc.type).toBe('perspective');
    expect(pc.fov).toBeGreaterThan(0);
    expect(oc.type).toBe('orthogonal');
    expect(oc.viewToWorldScale).toBeGreaterThan(0);
    expect(p.archive.topics[0]!.viewpoints[0]!.snapshot!.byteLength).toBeGreaterThan(1000);
  });

  it('reads component selection', async () => {
    const { archive } = await readBcf(fixture('buildingsmart', 'v21-component-selection.bcf'));
    const vis = archive.topics[0]!.viewpoints[0]!.visinfo!;
    expect(vis.components.selection.length).toBeGreaterThan(0);
    expect(vis.components.selection[0]!.ifcGuid).toMatch(/^[0-9A-Za-z_$]{22}$/);
  });

  it('reads BCF 3.0 wrapped labels', async () => {
    const { archive } = await readBcf(fixture('buildingsmart', 'v30-labels.bcf'));
    expect(archive.version).toBe('3.0');
    expect(archive.topics[0]!.labels).toEqual(['Architects']);
    expect(archive.topics[0]!.comments.length).toBeGreaterThan(0);
    expect(archive.topics[0]!.serverAssignedId).toBe('4');
  });
});

describe('readBcf: synthetic edge cases', () => {
  it('accepts an archive with zero topics', async () => {
    const { archive } = await readBcf(fixture('synthetic', 'edge-zero-topics.bcfzip'));
    expect(archive.topics).toEqual([]);
    expect(archive.version).toBe('2.1');
  });

  it('warns about a missing snapshot instead of failing', async () => {
    const { archive, warnings } = await readBcf(fixture('synthetic', 'edge-missing-snapshot.bcfzip'));
    expect(archive.topics).toHaveLength(1);
    expect(warnings.some((w) => w.code === 'missing-file')).toBe(true);
    expect(archive.topics[0]!.viewpoints[0]!.snapshot).toBeUndefined();
  });

  it('reads multiple viewpoints', async () => {
    const { archive } = await readBcf(fixture('synthetic', 'edge-multi-viewpoint.bcfzip'));
    expect(archive.topics[0]!.viewpoints).toHaveLength(3);
    expect(archive.topics[0]!.viewpoints.every((v) => v.snapshot && v.visinfo)).toBe(true);
  });

  it('handles BOM, CRLF and Turkish characters', async () => {
    const { archive } = await readBcf(fixture('synthetic', 'edge-turkish-bom.bcfzip'));
    const t = archive.topics[0]!;
    expect(t.title).toBe('3. kat kolon–kanal çakışması (ĞÜŞİÖÇ ğüşıöç)');
    expect(t.topicType).toBe('Çakışma');
    expect(t.comments[0]!.comment).toContain('Kiriş kesiti değişemez');
  });

  it('reads BCF 2.0 default viewpoint files and flat components', async () => {
    const { archive } = await readBcf(fixture('synthetic', 'edge-bcf20-default-viewpoint.bcfzip'));
    expect(archive.version).toBe('2.0');
    const vp = archive.topics[0]!.viewpoints[0]!;
    expect(vp.snapshot).toBeDefined();
    expect(vp.visinfo!.components.selection).toHaveLength(2);
    expect(vp.visinfo!.camera!.fov).toBe(45);
  });

  it('reads BCF 3.0 nested comments, viewpoints and document references', async () => {
    const { archive } = await readBcf(fixture('synthetic', 'edge-bcf30.bcfzip'));
    expect(archive.version).toBe('3.0');
    const t = archive.topics[0]!;
    expect(t.labels).toEqual(['MEP', 'Level 2']);
    expect(t.comments).toHaveLength(1);
    expect(t.comments[0]!.viewpointGuid).toBe(t.viewpoints[0]!.guid);
    expect(t.viewpoints[0]!.visinfo!.camera!.type).toBe('orthogonal');
    expect(t.viewpoints[0]!.visinfo!.camera!.aspectRatio).toBe(1.6);
    expect(t.referenceLinks).toEqual(['https://example.com/issue/1']);
    expect(t.documentReferences[0]!.referencedDocument).toBe('https://example.com/spec.pdf');
    expect(t.serverAssignedId).toBe('ISS-1');
    expect(archive.project?.name).toContain('Harbor View');
  });

  it('rejects files that are not ZIP archives', async () => {
    await expect(readBcf(fixture('synthetic', 'corrupt.bcfzip'))).rejects.toMatchObject({ code: 'not-a-zip' });
  });

  it('rejects ZIPs without BCF content', async () => {
    await expect(readBcf(fixture('synthetic', 'not-bcf.zip'))).rejects.toBeInstanceOf(BcfError);
    await expect(readBcf(fixture('synthetic', 'not-bcf.zip'))).rejects.toMatchObject({ code: 'not-bcf' });
  });

  it('guards against oversized archives', async () => {
    await expect(readBcf(demo('round-1.bcfzip'), { maxUncompressedBytes: 10_000 })).rejects.toMatchObject({ code: 'too-large' });
    await expect(readBcf(demo('round-1.bcfzip'), { maxEntries: 5 })).rejects.toMatchObject({ code: 'too-many-entries' });
  });

  it('derives stable GUIDs for topics without valid GUIDs', async () => {
    const zip = new JSZip();
    zip.file('bcf.version', '<Version VersionId="2.1" />');
    zip.file('folder-a/markup.bcf', '<Markup><Topic Guid="not-a-guid"><Title>x</Title></Topic></Markup>');
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const a = await readBcf(bytes);
    const b = await readBcf(bytes);
    expect(a.archive.topics[0]!.guid).toBe(b.archive.topics[0]!.guid);
    expect(a.warnings.some((w) => w.code === 'invalid-guid')).toBe(true);
  });

  it('skips duplicate topic GUIDs with a warning', async () => {
    const g = stableGuid('dup');
    const zip = new JSZip();
    zip.file('bcf.version', '<Version VersionId="2.1" />');
    zip.file('a/markup.bcf', `<Markup><Topic Guid="${g}"><Title>one</Title></Topic></Markup>`);
    zip.file('b/markup.bcf', `<Markup><Topic Guid="${g}"><Title>two</Title></Topic></Markup>`);
    const { archive, warnings } = await readBcf(await zip.generateAsync({ type: 'uint8array' }));
    expect(archive.topics).toHaveLength(1);
    expect(warnings.some((w) => w.code === 'duplicate-topic')).toBe(true);
  });

  it('guesses the version when bcf.version is missing and reports malformed markup', async () => {
    const zip = new JSZip();
    zip.file(`${stableGuid('x')}/markup.bcf`, `<Markup><Topic Guid="${stableGuid('x')}"><Title>ok</Title><CreationDate>yesterday</CreationDate></Topic></Markup>`);
    zip.file(`${stableGuid('y')}/markup.bcf`, '<Markup><Topic');
    const { archive, warnings } = await readBcf(await zip.generateAsync({ type: 'uint8array' }));
    expect(archive.version).toBe('2.1');
    expect(archive.topics).toHaveLength(1);
    const codes = warnings.map((w) => w.code);
    expect(codes).toContain('missing-version');
    expect(codes).toContain('invalid-date');
    expect(codes).toContain('parse-error');
  });
});

describe('demo data', () => {
  it('round 1 has 25 topics across 5 storeys with snapshots', async () => {
    const { archive, warnings } = await readBcf(demo('round-1.bcfzip'));
    expect(warnings).toEqual([]);
    expect(archive.topics).toHaveLength(25);
    expect(archive.topics.every((t) => t.viewpoints[0]?.snapshot)).toBe(true);
  });

  it('round 2 keeps GUIDs of round 1', async () => {
    const r1 = await readBcf(demo('round-1.bcfzip'));
    const r2 = await readBcf(demo('round-2.bcfzip'));
    const g1 = new Set(r1.archive.topics.map((t) => t.guid));
    const g2 = r2.archive.topics.map((t) => t.guid);
    expect(g2.filter((g) => g1.has(g))).toHaveLength(24);
    expect(g2.filter((g) => !g1.has(g))).toHaveLength(4);
  });
});

describe('writeBcf21', () => {
  const sources: Array<[string, () => Uint8Array]> = [
    ['demo round 1', () => demo('round-1.bcfzip')],
    ['buildingSMART maximum information', () => fixture('buildingsmart', 'v21-maximum-information.bcf')],
    ['buildingSMART component selection', () => fixture('buildingsmart', 'v21-component-selection.bcf')],
    ['BCF 3.0 edge case', () => fixture('synthetic', 'edge-bcf30.bcfzip')],
    ['multi viewpoint', () => fixture('synthetic', 'edge-multi-viewpoint.bcfzip')],
    ['Turkish + BOM', () => fixture('synthetic', 'edge-turkish-bom.bcfzip')],
  ];

  for (const [name, load] of sources) {
    it(`round-trips ${name} (read → write → read)`, async () => {
      const first = await readBcf(load());
      const written = await writeBcf21(first.archive);
      const second = await readBcf(written);
      expect(second.archive.version).toBe('2.1');
      const a = comparable({ ...first.archive, version: '2.1' }) as { topics: Array<Record<string, unknown>> };
      const b = comparable(second.archive) as { topics: Array<Record<string, unknown>> };
      // Dates may be normalised to xs:dateTime by the writer; compare them as instants.
      const norm = (x: unknown): unknown =>
        JSON.parse(JSON.stringify(x), (_k, v: unknown) =>
          typeof v === 'string' && /^\d{4}-\d{2}-\d{2}(T|$)/.test(v) ? new Date(v).toISOString() : v,
        );
      expect(norm(b)).toEqual(norm(a));
    });
  }

  it('produces output that validates against the BCF 2.1 XSDs', async () => {
    const inputs = [
      demo('round-2.bcfzip'),
      fixture('buildingsmart', 'v21-maximum-information.bcf'),
      fixture('buildingsmart', 'v21-orthogonal-camera.bcf'),
      fixture('synthetic', 'edge-bcf30.bcfzip'),
      fixture('synthetic', 'edge-bcf20-default-viewpoint.bcfzip'),
      fixture('synthetic', 'edge-turkish-bom.bcfzip'),
    ];
    const schemas = {
      markup: xsd('markup.xsd'),
      visinfo: xsd('visinfo.xsd'),
      version: xsd('version.xsd'),
      project: xsd('project.xsd'),
    };
    for (const input of inputs) {
      const { archive } = await readBcf(input);
      const files = buildBcf21Files(archive);
      const groups: Record<keyof typeof schemas, Array<{ fileName: string; contents: string }>> = {
        markup: [],
        visinfo: [],
        version: [],
        project: [],
      };
      let i = 0;
      for (const [path, content] of files) {
        if (typeof content !== 'string') continue;
        const fileName = `f${i++}.xml`;
        if (path.endsWith('markup.bcf')) groups.markup.push({ fileName, contents: content });
        else if (path.endsWith('.bcfv')) groups.visinfo.push({ fileName, contents: content });
        else if (path === 'bcf.version') groups.version.push({ fileName, contents: content });
        else if (path === 'project.bcfp') groups.project.push({ fileName, contents: content });
      }
      for (const key of Object.keys(groups) as Array<keyof typeof schemas>) {
        if (groups[key].length === 0) continue;
        const result = await validateXML({ xml: groups[key], schema: { fileName: `${key}.xsd`, contents: schemas[key] } });
        expect(result.errors.map((e) => e.rawMessage)).toEqual([]);
        expect(result.valid).toBe(true);
      }
    }
  });

  it('keeps JPEG snapshots as .jpg and avoids file name collisions', async () => {
    const { archive } = await readBcf(fixture('synthetic', 'edge-multi-viewpoint.bcfzip'));
    const t = archive.topics[0]!;
    t.viewpoints[0]!.snapshot = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    t.viewpoints[1]!.viewpointFile = 'same.bcfv';
    t.viewpoints[2]!.viewpointFile = 'same.bcfv';
    const files = [...buildBcf21Files(archive).keys()];
    expect(files.some((f) => f.endsWith('.jpg'))).toBe(true);
    expect(files.filter((f) => f.endsWith('same.bcfv'))).toHaveLength(1);
    expect(new Set(files).size).toBe(files.length);
  });

  it('normalises dates to xs:dateTime', () => {
    expect(toXsDateTime('2026-12-20')).toBe('2026-12-20T00:00:00.000Z');
    expect(toXsDateTime('2026-12-01T09:00:00+03:00')).toBe('2026-12-01T09:00:00+03:00');
    expect(toXsDateTime('garbage')).toBeUndefined();
  });
});

describe('readVisInfo', () => {
  it('parses a standalone .bcfv and reports bad XML', () => {
    const ok = readVisInfo(
      '<VisualizationInfo Guid="x"><Components><Visibility DefaultVisibility="false"><Exceptions><Component IfcGuid="0YvctVUKr0kugbFTf53O9L"/></Exceptions></Visibility></Components></VisualizationInfo>',
    );
    expect(ok.visinfo!.components.visibility.defaultVisibility).toBe(false);
    expect(ok.visinfo!.components.visibility.exceptions).toHaveLength(1);
    const bad = readVisInfo('<VisualizationInfo');
    expect(bad.visinfo).toBeUndefined();
    expect(bad.warnings[0]!.code).toBe('parse-error');
  });
});
