export interface ToolEntry {
  name: string;
  version: string;
  role: string;
  /** Where the dependency is declared or used. */
  source: string;
  group: 'Backend' | 'Data' | 'Frontend' | 'Delivery' | 'Testing';
}

/** Versions come from pyproject.toml, ui/package.json (installed lock) and the Dockerfiles. */
export const TOOLS: ToolEntry[] = [
  { group: 'Backend', name: 'Python', version: '3.12', role: 'Runtime for the gateway API (requires-python >= 3.12)', source: 'pyproject.toml, Dockerfile (python:3.12-slim)' },
  { group: 'Backend', name: 'FastAPI', version: '0.169.0', role: 'HTTP routes, Swagger UI at /docs, OpenAPI at /openapi.json', source: 'pyproject.toml, app/main.py' },
  { group: 'Backend', name: 'Uvicorn', version: '0.38.0', role: 'ASGI server that runs app.main:app', source: 'pyproject.toml, Dockerfile CMD' },
  { group: 'Backend', name: 'Pydantic', version: '2.14.4', role: 'Request and response models in app/main.py', source: 'pyproject.toml, app/main.py' },
  { group: 'Backend', name: 'pydantic-settings', version: '2.10.1', role: 'Settings class with the GATEWAY_ environment prefix', source: 'pyproject.toml, app/config.py' },
  { group: 'Backend', name: 'MCP Python SDK (FastMCP)', version: '1.30.0', role: 'Exposes completion.create, usage.summary and routing.profiles over stdio', source: 'pyproject.toml, app/mcp_server.py' },
  { group: 'Backend', name: 'boto3', version: '1.40.0', role: 'Amazon Bedrock Converse client, Parameter Store and CloudWatch adapters (used only when configured)', source: 'pyproject.toml, app/llm.py, app/config.py, app/agent.py' },
  { group: 'Data', name: 'psycopg', version: '3.3.11 (binary)', role: 'PostgreSQL driver for PostgresStore', source: 'pyproject.toml, app/store.py' },
  { group: 'Data', name: 'PostgreSQL 16 with pgvector image', version: 'pgvector/pgvector:pg16', role: 'Database service in docker compose. The gateway stores JSONB records; this code does not use vector columns.', source: 'docker-compose.yml' },
  { group: 'Delivery', name: 'Docker Compose', version: 'Compose Specification (no version key)', role: 'Runs the api, postgres and ui services together', source: 'docker-compose.yml' },
  { group: 'Frontend', name: 'React', version: '18.3.1', role: 'UI components and pages', source: 'ui/package.json, ui/src' },
  { group: 'Frontend', name: 'React Router', version: '7.18.8', role: 'Client-side routes for the left menu', source: 'ui/src/App.tsx' },
  { group: 'Frontend', name: 'Vite', version: '7.3.8', role: 'Dev server and build; proxies /api, /docs and /openapi.json to the API', source: 'ui/vite.config.ts' },
  { group: 'Frontend', name: '@vitejs/plugin-react', version: '4.7.0', role: 'React support for Vite', source: 'ui/vite.config.ts' },
  { group: 'Frontend', name: 'TypeScript', version: '5.9.3', role: 'Type checking for the UI (npm run typecheck)', source: 'ui/tsconfig.json' },
  { group: 'Delivery', name: 'Node.js', version: '22 (node:22-alpine)', role: 'Builds and serves the UI container', source: 'ui/Dockerfile' },
  { group: 'Testing', name: 'pytest', version: '8.4.1', role: 'Backend unit tests (tests/unit)', source: 'pyproject.toml, pytest.ini' },
  { group: 'Testing', name: 'pytest-cov', version: '6.2.1', role: 'Line coverage of app/', source: 'pyproject.toml' },
  { group: 'Testing', name: 'httpx', version: '0.29.0', role: 'HTTP client used by FastAPI TestClient in the API tests', source: 'pyproject.toml, tests/unit/test_api.py' },
  { group: 'Testing', name: 'Vitest', version: '3.2.7', role: 'UI unit tests and coverage (npm test)', source: 'ui/package.json' },
  { group: 'Testing', name: 'Testing Library (React and DOM)', version: '16.3.3 and 10.4.2', role: 'Renders UI components in tests', source: 'ui/package.json' },
  { group: 'Testing', name: 'jsdom', version: '31.3.0', role: 'Browser-like DOM for the UI tests', source: 'ui/package.json' },
];
