import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';
import { ParsedQuestionCandidate } from '@lan-quiz/shared';

interface StyledParagraph {
  text: string;
  hasBold: boolean;
  hasUnderline: boolean;
  boldTextRatio: number;
  underlineTextRatio: number;
}

const QUESTION_START_RE = /^(?:câu\s*\d+|question\s*\d+|\d+)\s*[:.)\-]\s*(.+)$/i;
const OPTION_LINE_RE = /^([A-Da-d])\s*[.):\-]\s*(.+)$/;
const ANSWER_LINE_RE = /^(?:đáp\s*án|answer|đ\.?a)\s*[:\-]?\s*([A-Da-d])\b/i;

function isWordFlagTrue(prop: unknown): boolean {
  if (prop === undefined || prop === null || prop === false) return false;
  if (typeof prop === 'object' && prop !== null) {
    const val = (prop as Record<string, unknown>)['@_w:val'];
    if (val === '0' || val === 'false' || val === 'none') return false;
  }
  return true;
}

function extractTextFromRun(run: Record<string, unknown>): string {
  const t = run['w:t'];
  if (t === undefined || t === null) return '';
  if (typeof t === 'string' || typeof t === 'number') return String(t);
  if (Array.isArray(t)) {
    return t
      .map((item) =>
        typeof item === 'string' || typeof item === 'number'
          ? String(item)
          : String((item as Record<string, unknown>)?.['#text'] ?? '')
      )
      .join('');
  }
  if (typeof t === 'object') {
    const textVal = (t as Record<string, unknown>)['#text'];
    return textVal !== undefined ? String(textVal) : '';
  }
  return '';
}

function extractStyledParagraphs(xmlContent: string): StyledParagraph[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    trimValues: false,
    isArray: (name) => name === 'w:p' || name === 'w:r' || name === 'w:t',
  });

  const parsed = parser.parse(xmlContent);
  const body = parsed?.['w:document']?.['w:body'];
  const paragraphsRaw: Array<Record<string, unknown>> = body?.['w:p'] || [];

  const result: StyledParagraph[] = [];

  for (const p of paragraphsRaw) {
    const runs: Array<Record<string, unknown>> = Array.isArray(p['w:r'])
      ? p['w:r']
      : p['w:r']
        ? [p['w:r'] as Record<string, unknown>]
        : [];

    let fullText = '';
    let boldChars = 0;
    let underlineChars = 0;
    let totalNonSpaceChars = 0;

    for (const r of runs) {
      const text = extractTextFromRun(r);
      if (!text) continue;
      fullText += text;

      const trimmedLen = text.replace(/\s+/g, '').length;
      if (trimmedLen === 0) continue;

      totalNonSpaceChars += trimmedLen;
      const rPr = r['w:rPr'] as Record<string, unknown> | undefined;
      if (rPr) {
        if (isWordFlagTrue(rPr['w:b'])) {
          boldChars += trimmedLen;
        }
        if (isWordFlagTrue(rPr['w:u'])) {
          underlineChars += trimmedLen;
        }
      }
    }

    const clean = fullText.trim();
    if (!clean) continue;

    result.push({
      text: clean,
      hasBold: boldChars > 0,
      hasUnderline: underlineChars > 0,
      boldTextRatio: totalNonSpaceChars > 0 ? boldChars / totalNonSpaceChars : 0,
      underlineTextRatio:
        totalNonSpaceChars > 0 ? underlineChars / totalNonSpaceChars : 0,
    });
  }

  return result;
}

export async function parseDocxQuestions(
  buffer: Buffer
): Promise<ParsedQuestionCandidate[]> {
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Không tìm thấy word/document.xml trong file .docx');
  }

  const xmlContent = await docFile.async('string');
  const paragraphs = extractStyledParagraphs(xmlContent);

  const candidates: ParsedQuestionCandidate[] = [];
  let current: {
    promptLines: string[];
    options: Array<{ text: string; isMarked: boolean } | null>;
    explicitAnswer: number | null;
  } | null = null;

  const flushCurrent = () => {
    if (!current) return;
    const warnings: string[] = [];
    const prompt = current.promptLines.join(' ').trim();
    if (!prompt) {
      warnings.push('Thiếu nội dung câu hỏi.');
    }

    const finalOptions: [string, string, string, string] = ['', '', '', ''];
    const markedIndices: number[] = [];

    for (let i = 0; i < 4; i++) {
      const opt = current.options[i];
      if (!opt || !opt.text) {
        warnings.push(`Thiếu lựa chọn ${String.fromCharCode(65 + i)}.`);
      } else {
        finalOptions[i] = opt.text;
        if (opt.isMarked) {
          markedIndices.push(i);
        }
      }
    }

    let correctIndex: number | null = current.explicitAnswer;
    if (correctIndex === null) {
      if (markedIndices.length === 1) {
        correctIndex = markedIndices[0];
      } else if (markedIndices.length > 1) {
        warnings.push(
          `Có nhiều hơn 1 đáp án được in đậm/gạch chân (${markedIndices
            .map((i) => String.fromCharCode(65 + i))
            .join(', ')}).`
        );
      } else {
        warnings.push(
          'Chưa xác định được đáp án đúng (hãy in đậm hoặc gạch chân đáp án đúng).'
        );
      }
    }

    candidates.push({
      order_index: candidates.length,
      prompt,
      options: finalOptions,
      correct_index: correctIndex,
      warnings,
    });
    current = null;
  };

  for (const p of paragraphs) {
    const qMatch = p.text.match(QUESTION_START_RE);
    const optMatch = p.text.match(OPTION_LINE_RE);
    const ansMatch = p.text.match(ANSWER_LINE_RE);

    if (qMatch && !optMatch) {
      flushCurrent();
      current = {
        promptLines: [qMatch[1].trim()],
        options: [null, null, null, null],
        explicitAnswer: null,
      };
      continue;
    }

    if (!current) {
      // Allow starting a question even without "Câu 1:" if it's the first text before A.
      if (!optMatch && !ansMatch) {
        current = {
          promptLines: [p.text],
          options: [null, null, null, null],
          explicitAnswer: null,
        };
      }
      continue;
    }

    if (optMatch) {
      const letter = optMatch[1].toUpperCase();
      const idx = letter.charCodeAt(0) - 65;
      const optText = optMatch[2].trim();
      // Marked if underlined or mostly bold (or explicitly bolded option)
      const isMarked =
        p.underlineTextRatio >= 0.3 ||
        p.boldTextRatio >= 0.5 ||
        (p.hasUnderline && p.text.length > 2);

      current.options[idx] = { text: optText, isMarked };
      continue;
    }

    if (ansMatch) {
      const idx = ansMatch[1].toUpperCase().charCodeAt(0) - 65;
      current.explicitAnswer = idx;
      continue;
    }

    // Continuation of prompt if no options have been seen yet
    if (current.options.every((o) => o === null)) {
      current.promptLines.push(p.text);
    }
  }

  flushCurrent();
  return candidates;
}
