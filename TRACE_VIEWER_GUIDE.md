# Trace Viewer Setup & Usage Guide

## Overview
Playwright trace viewer allows you to inspect browser interactions, DOM snapshots, network requests (HAR), and screenshots recorded during test execution. This guide shows how to enable and use traces in the no-code automation platform.

---

## 1. Enable Trace Recording

### Option A: Enable for Specific Test Runs (Recommended)
Send `traceEnabled: true` in your execution request:

```json
{
  "featureContent": "Feature: Login\n  Scenario: Valid login\n    Given I navigate to home page\n    When I enter credentials",
  "baseUrl": "https://example.com",
  "browserConfig": {
    "traceEnabled": true
  }
}
```

### Option B: Enable Globally (Override Environment)
To enable traces even with `MCP_DISABLE_VIDEO_TRACE=true`, set in request:

```json
{
  "browserConfig": {
    "traceEnabled": true
  }
}
```

Note: Video recording can also be enabled separately:
```json
{
  "browserConfig": {
    "recordVideo": true,
    "traceEnabled": true
  }
}
```

---

## 2. View Recorded Traces

### Via Browser UI (Recommended)

After test execution completes, trace files are saved to:
```
artifacts/{executionId}/traces/
```

Access the trace viewer:
```
GET http://localhost:3000/api/execution/{executionId}/traces/{traceId}/viewer
```

**Example:**
```
http://localhost:3000/api/execution/abc-123/traces/trace-1234567890.trace/viewer
```

The trace viewer loads in your browser with:
- **Timeline**: Frame-by-frame browser actions
- **Inspector**: DOM snapshots and element selectors
- **Network**: HAR data showing all network requests
- **Screenshots**: Snapshots at each action

### Via API - List Traces

Get all trace files for an execution:
```
GET http://localhost:3000/api/execution/{executionId}/artifacts/files?type=trace
```

Response:
```json
{
  "traces": [
    {
      "name": "trace-1234567890.trace",
      "path": "traces/trace-1234567890.trace",
      "url": "/artifacts/{executionId}/traces/trace-1234567890.trace",
      "attempt": 1
    }
  ],
  "totalAttempts": 1
}
```

### Via API - Download Trace File

Download the raw trace file:
```
GET http://localhost:3000/api/execution/{executionId}/artifacts/{artifactId}
```

This returns the `.trace` file (ZIP format) that can be:
- Opened with Playwright Test (`npx playwright show-trace trace.trace`)
- Inspected offline
- Shared with teammates

---

## 3. Integration with Execution Flow

### Full Execution Response

When you trigger test execution with `traceEnabled: true`, the response includes artifact info:

```json
{
  "execution": {
    "id": "run-123",
    "status": "completed",
    "items": [
      {
        "id": "scenario-1",
        "scenarioName": "Valid login",
        "status": "passed",
        "hasVideo": false,
        "generatedCode": "..."
      }
    ],
    "artifactsPath": "/artifacts/run-123"
  }
}
```

After execution, fetch artifacts:
```
GET /api/execution/run-123/artifacts/files?type=trace
```

### Retry with Trace

When retrying a failed scenario, new traces are generated:
```
POST /api/execution/{id}/retry/{itemId}
```

New trace file is saved as `trace-{timestamp}.trace`

---

## 4. Trace File Structure

Playwright traces are ZIP files containing:
- **metadata.json**: Trace metadata (timestamps, browser info)
- **frames.ndjson**: Frame data (DOM snapshots, coordinates)
- **network.ndjson**: Network requests (HAR format)
- **screenshots/**: Screenshot PNGs at key interactions

---

## 5. Disable Artifact Recording (Current Workaround)

The environment variable `MCP_DISABLE_VIDEO_TRACE=true` is set by default to prevent MCP startup issues.

### To Override and Enable Traces Per-Request:
1. Set `traceEnabled: true` in your request
2. The controller checks: `disableArtifacts = process.env.MCP_DISABLE_VIDEO_TRACE === 'true'`
3. If false or not set, traces are recorded
4. **Per-request override always wins**

### To Enable Traces Globally:
Remove or comment out from `.env`:
```bash
# MCP_DISABLE_VIDEO_TRACE=true
```

Then restart the backend.

---

## 6. CLI - View Traces Locally

Download a trace file and view offline:

```bash
# Download trace file
curl -o trace.trace "http://localhost:3000/api/execution/run-123/artifacts/files?type=trace"

# View with Playwright CLI
npx playwright show-trace trace.trace
```

---

## 7. Debugging with Traces

Common use cases:

### Missing Element Steps
Check trace timeline to see what the DOM looked like at each step:
1. Open trace viewer
2. Click frame at failure point
3. Inspect DOM snapshot to find correct selector

### Network Issues
Expand Network tab in trace viewer to:
- See failed requests
- Check request/response timing
- Identify API bottlenecks

### Visual Debugging  
Screenshot at each step helps identify:
- Unexpected page state
- Element visibility issues
- Layout changes

---

## 8. Architecture

**Trace Recording Flow:**
```
Request with traceEnabled: true
  ↓
ExecutionController checks MCP_DISABLE_VIDEO_TRACE
  ↓
PlaywrightTestRunner passes to config
  ↓
TestOrchestrator.initializeMcpClient()
  ↓
PlaywrightMcpClientReal.connect() adds --save-trace arg
  ↓
@playwright/mcp@latest spawned with --save-trace
  ↓
MCP server records traces during test execution
  ↓
collectTracePathsFromDirectory() finds trace files
  ↓
collect-artifacts.usecase saves to artifacts DB
  ↓
Traces available via /api/execution/:id/artifacts
```

---

## 9. Troubleshooting

### No Traces Generated
- Check: `browserConfig.traceEnabled === true`
- Check: `MCP_DISABLE_VIDEO_TRACE !== 'true'` (or override in request)
- Check: Execution completed successfully (status !== 'failed')
- Check: `/artifacts/{id}/traces/` directory exists

### Trace Viewer Won't Load
- Ensure trace file exists: `GET /artifacts/{id}/traces/{file}`
- Check browser console for CDN errors (trace-viewer.js)
- Verify trace file is valid ZIP format
- Try downloading trace file and using CLI

### MCP Connection Failing
- This is why traces are disabled by default (MCP_DISABLE_VIDEO_TRACE=true)
- Enable traces selectively via request: `traceEnabled: true`
- Consider re-enabling globally once MCP startup is stable

---

## 10. Performance Notes

- **Trace Size**: 5-50MB per test (depends on DOM complexity)
- **Recording Overhead**: ~10-20% slower execution
- **Storage**: Plan for ~100MB per 10 test runs
- **Viewer Load**: First load ~2-3 seconds, subsequent loads faster

---

## API Reference

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/execution/run` | POST | Create execution with `traceEnabled: true` |
| `/execution/:id/artifacts/files?type=trace` | GET | List traces for execution |
| `/execution/:id/traces/:traceId/viewer` | GET | View trace in browser |
| `/execution/:id/artifacts/:artifactId` | GET | Download trace file |
| `/execution/:id/status` | GET | Check execution status + artifact paths |

---

## Next Steps

1. **Enable traces** in your next test run via request: `{"browserConfig": {"traceEnabled": true}}`
2. **View the trace** at: `http://localhost:3000/api/execution/{id}/traces/{file}/viewer`
3. **Inspect** DOM, network, and screenshots in the viewer
4. **Debug** issues using trace timeline and snapshots
5. **Share** trace files with team for collaboration
