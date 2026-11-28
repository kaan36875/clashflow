# Clashflow privacy policy (draft – review before publishing)

_Last updated: <date>_

Clashflow ("the app") is a Forge app for Jira Cloud published by <publisher name> ("we").

## What the app processes
- BCF files you choose to import. They are read **in your browser**; the file itself is not stored by us.
- From each BCF topic: title, description, status, priority, labels, assignee e-mail, dates, comments, viewpoint camera, IFC element GUIDs, snapshot images.
- An optional element index (IFC GUID → type, storey, name) that you create from your own IFC files. It is read in your browser; only derived values (storey, discipline, element types and up to 10 element names per issue) are stored.
- Your Jira account id, used by Jira and Forge to authorise requests.

## Where data is stored
All data stays inside your Atlassian cloud site:
- Jira issues, comments and attachments created by the app, Jira issue properties (`bcf`, `bcf-comments`) and a Jira project property with a short summary of the last five import rounds (`clashflow-rounds`).
- Forge storage hosted by Atlassian: topic-to-issue mapping, import history, project settings, small snapshot thumbnails, and a temporary lookup cache (issue type, priorities, e-mail → Jira account) that is deleted when an import finishes.
- Confluence pages, only when you ask the app or its Rovo agent to create a coordination report.

The app has **no egress**: it does not send data to any server outside Atlassian, and we have no access to your data. The app uses no tracking, analytics or cookies of its own.

## Retention and deletion
Data stays as long as the Jira issues and Forge storage exist. Uninstalling the app removes its Forge storage according to Atlassian's policies; issues, comments, attachments and pages created through the app remain yours and can be deleted in Jira and Confluence.

## Contact
<support e-mail or URL>
