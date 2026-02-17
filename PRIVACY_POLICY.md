# Privacy Policy - YouTube Search Enhancer

Last updated: 2026-02-17

## Overview

YouTube Search Enhancer is a Chrome extension that enhances YouTube's search functionality with sorting, filtering, and channel blocking features. This privacy policy explains how the extension handles user data.

## Data Collection

### Data We Collect and Store Locally

The following data is stored exclusively on your device using Chrome's built-in extension storage:

- **YouTube Data API Key**: Your personally provided API key, stored in `chrome.storage.local`. This key is never transmitted to any server other than Google's official YouTube Data API endpoints.
- **Blocked Channel List**: Channel IDs and titles you choose to block, stored in `chrome.storage.sync` (for cross-device sync) or `chrome.storage.local` (when the list exceeds sync storage limits).
- **Extension Settings**: Your filter, sort, and display preferences. These persist until you change them or uninstall the extension.
- **API Cache**: Temporary cache of YouTube API search results (automatically expires after 5 minutes).
- **API Quota Tracking**: Daily API usage counter (resets daily).

### Data We Do NOT Collect

- We do not collect any personal information (name, email, etc.)
- We do not collect browsing history
- We do not track user behavior or analytics
- We do not use cookies
- We do not collect YouTube account credentials

## How the Extension Works

### Content Scripts (youtube.com)

This extension injects content scripts into YouTube pages (`https://www.youtube.com/*`) to:

- Add a filter/sort dialog UI to the YouTube search page
- Display enhanced search results with additional metadata
- Add channel block buttons to video cards and channel pages
- Hide blocked channels and Shorts from the home page

One content script (`card-annotator.js`) runs in the page's main JavaScript context (MAIN world) to read YouTube's internal component data (channel IDs and content types from Polymer elements). This script only reads data attributes and writes custom `data-ytse-*` attributes to DOM elements. It does not modify YouTube's behavior, make network requests, or access any user credentials.

### Background Service Worker

The service worker handles YouTube Data API requests using your personally provided API key. It communicates only with `https://www.googleapis.com/youtube/v3/*` endpoints.

## Data Usage

All data stored by this extension is used solely for its stated purpose: enhancing YouTube search results with filtering, sorting, and blocking capabilities. Specifically:

- Your API key is used only to make requests to the YouTube Data API v3 (`https://www.googleapis.com/youtube/v3/`)
- Your blocked channel list is used only to hide videos from channels you have chosen to block
- Cached search results are used only to reduce redundant API calls and improve performance

## Data Retention

- **API Cache**: Automatically expires after 5 minutes
- **API Quota Tracking**: Resets daily
- **Blocked Channels, Presets, and Settings**: Persist until you manually remove them or uninstall the extension
- **API Key**: Persists until you manually remove it from the options page or uninstall the extension

## Data Sharing

**We do not sell, share, or transfer any user data to third parties.**

The only external communication this extension makes is to Google's official YouTube Data API v3 endpoints (`https://www.googleapis.com/youtube/v3/*`) using your personally provided API key. No data is sent to any other server.

## Data Security

- API keys are stored using Chrome's sandboxed extension storage (`chrome.storage.local`), which is isolated from other extensions and web pages
- The API key input field uses password masking by default
- All API communications use HTTPS encryption
- No data is transmitted over unencrypted connections

## Required Permissions

- **storage**: To save your settings, blocked channels, presets, and API key locally
- **host_permissions (youtube.com)**: To inject content scripts that add filtering UI and block buttons to YouTube pages
- **host_permissions (googleapis.com)**: To make YouTube Data API v3 requests from the background service worker

## User Control

You have full control over your data:

- **Delete API key**: Remove your API key at any time from the extension's options page
- **Clear blocked channels**: Remove all blocked channels from the options page
- **Export/Import**: Export or import your blocked channel list as a JSON file
- **Uninstall**: Uninstalling the extension removes all locally stored data

## Third-Party Services

This extension uses the YouTube Data API v3, which is subject to:
- [Google Privacy Policy](https://policies.google.com/privacy)
- [YouTube Terms of Service](https://www.youtube.com/t/terms)
- [YouTube API Services Terms of Service](https://developers.google.com/youtube/terms/api-services-terms-of-service)

## Limited Use Disclosure

This extension's use of information received from Google APIs adheres to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.

## Changes to This Policy

We may update this privacy policy from time to time. Any changes will be reflected in the "Last updated" date at the top of this document.

## Contact

If you have questions about this privacy policy, please open an issue on the extension's GitHub repository:
https://github.com/keeno1202/youtube-search-enhancer/issues
