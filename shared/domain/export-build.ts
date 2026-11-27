// Turns export data from the backend (plus downloaded attachments) into a BCF archive.
import { readVisInfo } from '../bcf-core/read';
import type { BcfArchive, BcfTopic, BcfViewpoint, BcfVisInfo } from '../bcf-core/types';
import type { ExportTopic, ExportViewpoint } from './contract';

export interface ViewpointFiles {
  bcfvXml?: string;
  snapshot?: Uint8Array;
}

function visinfoFromSummary(v: ExportViewpoint): BcfVisInfo {
  const vis: BcfVisInfo = {
    guid: v.guid,
    components: {
      selection: v.componentsSample.map((g) => ({ ifcGuid: g })),
      visibility: { defaultVisibility: true, exceptions: [] },
      coloring: [],
    },
    lines: [],
    clippingPlanes: [],
  };
  if (v.camera) vis.camera = { ...v.camera };
  return vis;
}

export function exportTopicToBcf(t: ExportTopic, files: ReadonlyMap<string, ViewpointFiles> = new Map()): { topic: BcfTopic; warnings: string[] } {
  const warnings: string[] = [];
  const viewpoints: BcfViewpoint[] = t.viewpoints.map((v) => {
    const f = files.get(v.guid);
    const vp: BcfViewpoint = { guid: v.guid };
    let vis: BcfVisInfo | undefined;
    if (f?.bcfvXml) {
      const parsed = readVisInfo(f.bcfvXml);
      vis = parsed.visinfo;
      if (!vis) warnings.push(`${t.issueKey}: viewpoint ${v.guid} could not be parsed; rebuilt from the stored summary.`);
    }
    vp.visinfo = vis ?? visinfoFromSummary(v);
    if (f?.snapshot) vp.snapshot = f.snapshot;
    return vp;
  });
  const topic: BcfTopic = {
    guid: t.guid,
    title: t.title,
    topicStatus: t.topicStatus,
    labels: t.labels,
    referenceLinks: t.referenceLinks,
    creationDate: t.creationDate,
    creationAuthor: t.creationAuthor,
    headerFiles: [],
    documentReferences: [],
    relatedTopics: [],
    comments: t.comments.map((c) => ({
      guid: c.guid,
      date: c.date,
      author: c.author,
      comment: c.comment,
      ...(c.modifiedDate ? { modifiedDate: c.modifiedDate } : {}),
    })),
    viewpoints,
  };
  if (t.description) topic.description = t.description;
  if (t.topicType) topic.topicType = t.topicType;
  if (t.priority) topic.priority = t.priority;
  if (t.assignedTo) topic.assignedTo = t.assignedTo;
  if (t.dueDate) topic.dueDate = t.dueDate;
  if (t.modifiedDate) topic.modifiedDate = t.modifiedDate;
  if (t.stage) topic.stage = t.stage;
  return { topic, warnings };
}

export function exportArchive(topics: BcfTopic[], project?: { id: string; name?: string }): BcfArchive {
  return { version: '2.1', ...(project ? { project } : {}), topics };
}
