#!/usr/bin/env node
/**
 * Sivasakthi Publishing Studio — Editorial Humanization QA Auditor
 * Zero-dependency CLI scanner based on the 26-pattern Humanizer editorial standard.
 * Copyright (c) 2026 E. Karthickeyan (Sivasakthi Stores). All Rights Reserved.
 */

import fs from 'node:fs';
import path from 'node:path';

const RULES = [
  {
    id: 'ai-vocab',
    severity: 'medium',
    weight: 4,
    label: 'High-frequency AI buzzword',
    pattern: /\b(delve|delves|delving|tapestry|testament|pivotal|underscore|underscores|foster|fosters|interplay|garner|vibrant|intricate|intricacies|landscape|crucial|realm|beacon|nuanced|multifaceted|holistic|synergy|embark)\b/gi
  },
  {
    id: 'promotional-hype',
    severity: 'high',
    weight: 6,
    label: 'Promotional / puffery phrasing',
    pattern: /\b(breathtaking|groundbreaking|game-changer|boasts a|nestled in|stands as a testament|rich cultural|must-visit|cutting-edge|revolutionary)\b/gi
  },
  {
    id: 'copula-avoidance',
    severity: 'medium',
    weight: 4,
    label: 'Copula avoidance (replace with "is" / "has")',
    pattern: /\b(serves as a|stands as a|acts as a|functions as a|represents a key|marks a pivotal)\b/gi
  },
  {
    id: 'negative-parallelism',
    severity: 'high',
    weight: 6,
    label: 'Formulaic negative-parallelism contrast',
    pattern: /\b(not only\b.{1,60}\bbut also|it'?s not just\b.{1,50}\bit'?s|not merely\b.{1,50}\bbut|more than just a)\b/gi
  },
  {
    id: 'filler-opener-closer',
    severity: 'medium',
    weight: 5,
    label: 'Boilerplate opener / summary cliché',
    pattern: /\b(in today'?s fast-paced world|in conclusion,|to summarize,|all in all,|without further ado|at the end of the day,|it is important to note that|in order to)\b/gi
  },
  {
    id: 'vague-attribution',
    severity: 'medium',
    weight: 4,
    label: 'Vague weasel-word attribution',
    pattern: /\b(experts say|observers note|critics argue|industry experts|widely regarded as|many believe)\b/gi
  }
];

function analyzeText(text) {
  const lines = text.split(/\r?\n/);
  const wordCount = (text.match(/\b[\w'’-]+\b/g) || []).length;
  const emDashCount = (text.match(/—/g) || []).length;
  const findings = [];

  lines.forEach((line, idx) => {
    for (const rule of RULES) {
      let match;
      rule.pattern.lastIndex = 0;
      while ((match = rule.pattern.exec(line)) !== null) {
        findings.push({
          line: idx + 1,
          ruleId: rule.id,
          severity: rule.severity,
          weight: rule.weight,
          label: rule.label,
          matched: match[0],
          excerpt: line.trim().slice(0, 140)
        });
      }
    }
  });

  const emDashPerThousand = wordCount > 0 ? (emDashCount / wordCount) * 1000 : 0;
  let penalty = findings.reduce((acc, f) => acc + f.weight, 0);
  if (emDashPerThousand > 8) {
    penalty += Math.min(20, Math.round((emDashPerThousand - 8) * 1.5));
  }

  const normalizedPenalty = wordCount > 0 ? (penalty / Math.max(1, wordCount / 250)) : penalty;
  const score = Math.max(0, Math.min(100, Math.round(100 - normalizedPenalty)));

  return {
    wordCount,
    lineCount: lines.length,
    emDashCount,
    emDashPer1kWords: Number(emDashPerThousand.toFixed(2)),
    findingsCount: findings.length,
    naturalnessScore: score,
    verdict: score >= 85 ? 'PUBLISH_READY' : score >= 65 ? 'NEEDS_LIGHT_EDIT' : 'HEAVY_HUMANIZATION_NEEDED',
    findings
  };
}

function main() {
  const args = process.argv.slice(2);
  const jsonFlag = args.includes('--json');
  const fileArg = args.find(a => !a.startsWith('-'));

  if (!fileArg) {
    console.error('Usage: node scripts/editorial_audit.mjs <path-to-file.md|txt> [--json]');
    process.exit(1);
  }

  const resolved = path.resolve(fileArg);
  if (!fs.existsSync(resolved)) {
    console.error(`File not found: ${resolved}`);
    process.exit(1);
  }

  const content = fs.readFileSync(resolved, 'utf8');
  const report = analyzeText(content);

  if (jsonFlag) {
    console.log(JSON.stringify({ file: path.basename(resolved), ...report }, null, 2));
    return;
  }

  console.log('============================================================');
  console.log(' SIVASAKTHI PUBLISHING STUDIO — EDITORIAL QA AUDIT REPORT');
  console.log('============================================================');
  console.log(`File              : ${path.basename(resolved)}`);
  console.log(`Words / Lines     : ${report.wordCount} words / ${report.lineCount} lines`);
  console.log(`Em-dash density   : ${report.emDashCount} (${report.emDashPer1kWords} per 1k words)`);
  console.log(`Naturalness Score : ${report.naturalnessScore}/100 [${report.verdict}]`);
  console.log(`Flags Detected    : ${report.findingsCount}`);
  if (report.findings.length > 0) {
    console.log('\nFlagged Lines:');
    for (const f of report.findings.slice(0, 30)) {
      console.log(`  Line ${f.line} [${f.ruleId}] "${f.matched}" -> ${f.label}`);
    }
    if (report.findings.length > 30) {
      console.log(`  ... and ${report.findings.length - 30} more findings (use --json for full list).`);
    }
  } else {
    console.log('\nNo common synthetic phrasing patterns detected.');
  }
}

main();
