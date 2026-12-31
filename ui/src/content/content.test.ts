import { describe, expect, it } from 'vitest';
import { GLOSSARY } from './glossary';
import { QUESTIONS } from './quizzes';
import { TOOLS } from './tools';
import { ABOUT } from './about';
import { CODE_LAYOUT, REQUEST_FLOW } from './codeExplainer';
import { repoFile, repoFileExists, squash } from '../test/project';

describe('Term glossary', () => {
  it('has at least 12 entries, each with a term, definition and location', () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(12);
    for (const g of GLOSSARY) {
      expect(g.term.trim()).not.toBe('');
      expect(g.definition.trim()).not.toBe('');
      expect(g.location.trim()).not.toBe('');
    }
  });

  it('has unique terms', () => {
    const terms = GLOSSARY.map((g) => g.term);
    expect(new Set(terms).size).toBe(terms.length);
  });

  it('names only files and symbols that exist in the repository', () => {
    for (const g of GLOSSARY) {
      for (const segment of g.location.split(';')) {
        const [file, names] = segment.split(':').map((s) => s.trim());
        expect(repoFileExists(file), `${g.term}: ${file}`).toBe(true);
        const text = repoFile(file);
        for (const name of (names ?? '').split(',').map((n) => n.trim()).filter(Boolean)) {
          const symbol = name.split('.').pop() ?? name;
          expect(text, `${g.term}: ${symbol} in ${file}`).toContain(symbol);
        }
      }
    }
  });
});

describe('Check My Understanding', () => {
  it('has at least 7 questions', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(7);
  });

  it('gives each question 4 distinct options and exactly one correct answer index', () => {
    for (const q of QUESTIONS) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(Number.isInteger(q.answer)).toBe(true);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThanOrEqual(3);
      expect(q.explanation.trim()).not.toBe('');
    }
  });

  it('has unique question IDs', () => {
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
  });
});

describe('Tools & Frameworks', () => {
  it('lists no Azure, Redis, OpenTelemetry or LangChain entries', () => {
    const names = TOOLS.map((t) => t.name.toLowerCase()).join(' | ');
    for (const banned of ['azure', 'redis', 'opentelemetry', 'langchain', 'langgraph']) {
      expect(names).not.toContain(banned);
    }
  });

  it('pins the Python versions that pyproject.toml declares', () => {
    const pyproject = repoFile('pyproject.toml');
    const pins: [string, string][] = [
      ['FastAPI', 'fastapi==0.169.0'],
      ['Uvicorn', 'uvicorn==0.38.0'],
      ['Pydantic', 'pydantic==2.14.4'],
      ['pydantic-settings', 'pydantic-settings==2.10.1'],
      ['MCP Python SDK (FastMCP)', 'mcp==1.30.0'],
      ['boto3', 'boto3==1.40.0'],
      ['pytest', 'pytest==8.4.1'],
    ];
    for (const [name, pin] of pins) {
      expect(TOOLS.find((t) => t.name === name)?.version, name).toBeDefined();
      expect(pyproject, pin).toContain(`"${pin}"`);
    }
  });
});

describe('About this Project', () => {
  it('quotes the README Not exercised list and gives every criterion a status', () => {
    const readme = squash(repoFile('README.md'));
    expect(ABOUT.notExercised.length).toBeGreaterThanOrEqual(5);
    expect(readme).toContain('Live Amazon Bedrock calls.');
    expect(readme).toContain('CloudWatch metrics.');
    for (const c of ABOUT.criteria) {
      expect(c.status).toMatch(/^(Met offline|Not started)$/);
    }
  });

  it('names a test function for each met criterion that exists in the test file', () => {
    for (const c of ABOUT.criteria.filter((x) => x.status === 'Met offline')) {
      const [file, fn] = c.evidence.split('::');
      expect(repoFile(file)).toContain(`def ${fn}(`);
    }
  });
});

describe('Code explainer', () => {
  it('copies every excerpt verbatim from the file it names', () => {
    const all = [...CODE_LAYOUT, ...REQUEST_FLOW];
    for (const f of all) {
      expect(repoFileExists(f.file), f.file).toBe(true);
      if (f.excerpts.length === 0) continue;
      const text = squash(repoFile(f.file));
      for (const line of f.excerpts) {
        expect(text, `${f.file}: ${line}`).toContain(squash(line));
      }
    }
  });
});
