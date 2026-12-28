# GrpDup – Intelligent File Analysis and Duplicate Management System

GrpDup is a web-based file intelligence application designed to identify duplicate and similar files, analyse file contents, and help users manage storage efficiently.

## Features

- File inventory scanning.
- Exact duplicate detection using SHA-256 hashing.
- Near-duplicate content analysis.
- Contains-content detection.
- Filename similarity detection.
- Duplicate grouping and review.
- Safe cleanup of verified exact duplicates.
- Storage usage analytics.
- File content preview and viewing.

## Technology Stack

**Frontend**
- React.js
- JavaScript
- CSS
- Recharts

**Backend**
- Python
- FastAPI
- SHA-256 hashing
- File content extraction and similarity analysis

## Project Objective

The objective of GrpDup is to provide an intelligent file management platform that goes beyond filename-based duplicate detection by combining content analysis, duplicate classification, safe cleanup and storage insights.

## Planned Capabilities

- Browser-based file and folder uploads.
- Anonymous user workspaces.
- Saved scan history.
- Multi-device access.
- Responsive interface.
- Secure file processing and user isolation.

## Project Structure

```text
GrpDup/
├── backend/
│   ├── main.py
│   ├── requirements.txt
│   └── core/
├── frontend/
│   ├── index.html
│   ├── package.json
│   └── src/
└── README.md
```