# Devpost copy (drafts)

## Inspiration: new opening (put this before the existing paragraph)

A building is designed as several 3D models at once: one for the structure, one for pipes and ducts, one for the architecture. When they are combined, they collide in hundreds of places, like a duct running through a beam. Every week, someone has to track which of those clashes are still open and who is fixing each one, and today that tracking lives in screenshots and spreadsheets instead of the project's issue tracker.

*(Your existing Inspiration paragraph follows unchanged: "I am a civil engineer working with a Revit reinforcement modelling team. …")*

## Describe your contribution

This is a solo project. I designed and built all of Clashflow:

- the BCF library: parsing and writing BCF 2.0, 2.1 and 3.0, plus the sync logic that compares a new clash round with the issues already in Jira
- the Atlassian Forge app: the Jira project page, the BCF Topic issue panel, and import and export that run entirely on Atlassian
- the Rovo BIM Coordination Assistant agent and its actions, including the Confluence meeting report
- the tests and the demo data
- the demo video

The idea and the domain knowledge come from my own work as a civil engineer on a Revit reinforcement modelling team. I built it with Claude Code as a coding assistant.
