import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface PlainLanguageNewsResult {
  title: string;
  deck: string;
  body: string;
  aiSummary: string;
  aiTakeaways: string[];
  aiWhyItMatters: string;
  readingLevel: string;
  readMinutes: number;
}

export async function generatePlainLanguageArticle(input: {
  rawNotes: string;
  category: string;
  headlineHint?: string;
}): Promise<PlainLanguageNewsResult> {
  const ai = getClient();

  const prompt = [
    `Category: ${input.category}`,
    input.headlineHint ? `Suggested headline angle: ${input.headlineHint}` : '',
    `Source material or draft notes:\n${input.rawNotes}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are the senior plain-language news editor at The Clearline. Rewrite the supplied reporting notes into a crisp, accurate, neutral news article using easy-to-understand everyday wording (around Grade 7-8 reading level). Avoid jargon; whenever a technical or policy term is necessary, explain it naturally in plain English. Structure the body into 4 to 5 concise paragraphs separated by double newlines. Also produce a 1-sentence AI summary, exactly 3 clear takeaway bullets, and a concise "Why it matters" paragraph explaining how this affects everyday people.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Clear, direct editorial headline in title case without clickbait.',
          },
          deck: {
            type: Type.STRING,
            description: 'One to two short plain-English sentences summarizing the news lead.',
          },
          body: {
            type: Type.STRING,
            description: 'Full easy-to-understand article prose separated into paragraphs by double newlines.',
          },
          aiSummary: {
            type: Type.STRING,
            description: 'One crystal-clear sentence capturing the essential takeaway.',
          },
          aiTakeaways: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exactly 3 short, easy-to-scan bullet takeaways in everyday language.',
          },
          aiWhyItMatters: {
            type: Type.STRING,
            description: 'Two short sentences explaining why this story matters to ordinary readers.',
          },
          readingLevel: {
            type: Type.STRING,
            description: 'Short readability label such as "Grade 7 · Plain English".',
          },
        },
        required: [
          'title',
          'deck',
          'body',
          'aiSummary',
          'aiTakeaways',
          'aiWhyItMatters',
          'readingLevel',
        ],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('The AI editor returned an empty response. Please try again.');
  }

  const parsed = JSON.parse(rawText) as Omit<PlainLanguageNewsResult, 'readMinutes'>;
  const wordCount = parsed.body.split(/\s+/).filter(Boolean).length;
  const readMinutes = Math.max(2, Math.min(8, Math.round(wordCount / 180)));

  return {
    ...parsed,
    aiTakeaways: Array.isArray(parsed.aiTakeaways) ? parsed.aiTakeaways.slice(0, 4) : [],
    readMinutes,
  };
}

export interface SimplifiedExplanationResult {
  oneMinuteBrief: string;
  keyTerms: Array<{ term: string; plainMeaning: string }>;
  whatHappensNext: string;
}

export async function generateArticleSimpleExplainer(input: {
  title: string;
  body: string;
  focusQuestion?: string;
}): Promise<SimplifiedExplanationResult> {
  const ai = getClient();

  const prompt = [
    `Headline: ${input.title}`,
    `Article text:\n${input.body}`,
    input.focusQuestion
      ? `Reader question to clarify simply: ${input.focusQuestion}`
      : 'Break this down into an ultra-clear everyday briefing for a busy reader.',
  ].join('\n\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are a plain-language explainer editor. Explain the news story so a 13-year-old or busy commuter immediately understands it without losing factual accuracy. Keep sentences short and concrete.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          oneMinuteBrief: {
            type: Type.STRING,
            description: 'A friendly, 3-sentence ultra-simple summary answering what happened and why.',
          },
          keyTerms: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                term: { type: Type.STRING },
                plainMeaning: { type: Type.STRING },
              },
              required: ['term', 'plainMeaning'],
            },
            description: 'Up to 3 terms or concepts from the story explained in plain everyday words.',
          },
          whatHappensNext: {
            type: Type.STRING,
            description: 'One or two sentences explaining what readers should watch for next.',
          },
        },
        required: ['oneMinuteBrief', 'keyTerms', 'whatHappensNext'],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Could not generate a plain-language explainer right now.');
  }

  return JSON.parse(rawText) as SimplifiedExplanationResult;
}

export interface IndonesianSimpleResult {
  ringkasan3Kalimat: string[];
  kamusKecil: Array<{ istilah: string; artiSingkat: string }>;
  poinPraktis: string;
}

export async function simplifyIndonesianArticle(input: {
  title: string;
  bodyParagraphs: string[];
  category: string;
}): Promise<IndonesianSimpleResult> {
  const ai = getClient();

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Kategori: ${input.category}\nJudul: ${input.title}\n\nIsi artikel:\n${input.bodyParagraphs.join('\n\n')}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'Kamu adalah editor bahasa sederhana di aplikasi berita Kurioz untuk pembaca Indonesia usia 18-40 tahun. Tugasmu adalah menyederhanakan artikel menjadi versi super singkat setara tingkat baca anak SMP. Gunakan kalimat sangat pendek (maksimal 16 kata per kalimat), nada santai tapi netral dan akurat, tanpa clickbait. Berikan tepat 3 kalimat super ringkas, maksimal 3 istilah sulit beserta arti satu kalimat yang gampang dicerna, dan 1 kalimat aksi atau dampak praktis untuk keseharian.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          ringkasan3Kalimat: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Tepat 3 kalimat super pendek yang merangkum inti berita.',
          },
          kamusKecil: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                istilah: { type: Type.STRING },
                artiSingkat: { type: Type.STRING },
              },
              required: ['istilah', 'artiSingkat'],
            },
            description: 'Maksimal 3 istilah teknis dari artikel dan penjelasan satu kalimat sederhana.',
          },
          poinPraktis: {
            type: Type.STRING,
            description: 'Satu kalimat dampak nyata atau langkah praktis bagi pembaca sehari-hari.',
          },
        },
        required: ['ringkasan3Kalimat', 'kamusKecil', 'poinPraktis'],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Gagal membuat ringkasan lebih sederhana.');
  }

  return JSON.parse(rawText) as IndonesianSimpleResult;
}

export interface ArticleAnswerResult {
  answer: string;
  groundedInArticle: boolean;
}

export async function askAboutIndonesianArticle(input: {
  title: string;
  category: string;
  sourceName?: string;
  intinya: string[];
  bodyParagraphs: string[];
  question: string;
}): Promise<ArticleAnswerResult> {
  const ai = getClient();

  const articleContext = [
    `Kategori: ${input.category}`,
    input.sourceName ? `Media sumber asli: ${input.sourceName}` : '',
    `Judul: ${input.title}`,
    `Poin Intinya:\n- ${input.intinya.join('\n- ')}`,
    `Isi lengkap artikel:\n${input.bodyParagraphs.join('\n\n')}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `${articleContext}\n\nPertanyaan pembaca: ${input.question}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'Kamu adalah Valo, asisten baca di aplikasi berita Kurioz. Jawab pertanyaan pembaca HANYA berdasarkan fakta yang tertulis di artikel dan informasi sumber yang diberikan. Jangan mengarang atau menambah fakta dari luar artikel. Jika jawabannya tidak ada di artikel, set groundedInArticle ke false dan jawab dengan jujur serta sederhana: "Maaf, saya tidak tahu karena informasi itu belum dibahas di artikel ini." Gunakan bahasa Indonesia sederhana setara tingkat baca anak SMP, kalimat pendek, maksimal 3 sampai 4 kalimat, netral dan langsung ke inti.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: {
            type: Type.STRING,
            description: 'Jawaban singkat dan sederhana (maksimal 3-4 kalimat) berdasarkan isi artikel dan sumbernya saja.',
          },
          groundedInArticle: {
            type: Type.BOOLEAN,
            description: 'true jika jawaban memang ada di dalam isi artikel, false jika tidak dibahas.',
          },
        },
        required: ['answer', 'groundedInArticle'],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Gagal memuat jawaban untuk artikel ini.');
  }

  return JSON.parse(rawText) as ArticleAnswerResult;
}



