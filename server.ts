import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: "5mb" }));

const PORT = 3000;

// Initialize Gemini Client
const getGeminiAi = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn("GEMINI_API_KEY is missing. AI endpoints will fallback to rich mock data if unavailable.");
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
};

// API Health
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// 1. NCLEX MCQ Generator Endpoint
app.post("/api/ai/nclex-mcq", async (req, res) => {
  try {
    const { subject = "Med-Surg", count = 3, difficulty = "NCLEX-RN Standard" } = req.body;
    const ai = getGeminiAi();

    if (!ai) {
      return res.status(500).json({ error: "Gemini API Key is not configured." });
    }

    const prompt = `Generate ${count} high-yield NCLEX-RN multiple choice practice questions for BSN nursing students in the subject of "${subject}" at "${difficulty}" difficulty.
Each question must test priority nursing care, patient safety, or clinical judgment (including NextGen NCLEX style concepts).
Include clear rationale explaining why the correct answer is right and why distractors are incorrect.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: prompt,
      config: {
        systemInstruction: "You are an expert NCLEX-RN test item writer and nursing educator. Output valid structured JSON only.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              subject: { type: Type.STRING },
              question: { type: Type.STRING },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              correctAnswerIndex: { type: Type.INTEGER },
              rationale: { type: Type.STRING },
              categoryTag: { type: Type.STRING },
              clinicalPearl: { type: Type.STRING }
            },
            required: ["subject", "question", "options", "correctAnswerIndex", "rationale", "categoryTag", "clinicalPearl"]
          }
        }
      }
    });

    const jsonText = response.text || "[]";
    const questions = JSON.parse(jsonText);
    res.json({ questions });
  } catch (error: any) {
    console.error("Error generating NCLEX MCQs:", error);
    res.status(500).json({ error: error.message || "Failed to generate NCLEX questions" });
  }
});

// 2. Pharmacology Drug Card Generator Endpoint
app.post("/api/ai/drug-card", async (req, res) => {
  try {
    const { drugName } = req.body;
    if (!drugName) {
      return res.status(400).json({ error: "Drug name is required" });
    }

    const ai = getGeminiAi();
    if (!ai) {
      return res.status(500).json({ error: "Gemini API Key is not configured." });
    }

    const prompt = `Provide a comprehensive Pharmacology Drug Card for the medication "${drugName}" tailored for NCLEX-RN and BSN nursing students.
Cover: Generic & Brand names, Therapeutic & Pharmacologic Class, Mechanism of Action, Key Indications, Essential Nursing Considerations (Assessments, Labs, Patient Teaching), High-Risk Side Effects, Black Box Warnings (if any), and Antidote or key Monitoring Parameters.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: prompt,
      config: {
        systemInstruction: "You are a clinical pharmacologist and nursing professor. Provide accurate, high-yield drug study cards in JSON format.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            drugName: { type: Type.STRING },
            genericName: { type: Type.STRING },
            brandNames: { type: Type.ARRAY, items: { type: Type.STRING } },
            drugClass: { type: Type.STRING },
            mechanismOfAction: { type: Type.STRING },
            indications: { type: Type.ARRAY, items: { type: Type.STRING } },
            keySideEffects: { type: Type.ARRAY, items: { type: Type.STRING } },
            blackBoxWarnings: { type: Type.ARRAY, items: { type: Type.STRING } },
            nursingConsiderations: { type: Type.ARRAY, items: { type: Type.STRING } },
            antidoteOrLabs: { type: Type.STRING },
            highYieldNclexTip: { type: Type.STRING }
          },
          required: ["drugName", "genericName", "drugClass", "mechanismOfAction", "keySideEffects", "nursingConsiderations", "highYieldNclexTip"]
        }
      }
    });

    const card = JSON.parse(response.text || "{}");
    res.json({ card });
  } catch (error: any) {
    console.error("Error generating drug card:", error);
    res.status(500).json({ error: error.message || "Failed to generate drug card" });
  }
});

// 3. Care Plan Breakdown Endpoint
app.post("/api/ai/care-plan", async (req, res) => {
  try {
    const { topicOrDiagnosis } = req.body;
    if (!topicOrDiagnosis) {
      return res.status(400).json({ error: "Topic or NANDA diagnosis is required" });
    }

    const ai = getGeminiAi();
    if (!ai) {
      return res.status(500).json({ error: "Gemini API Key is not configured." });
    }

    const prompt = `Construct an evidence-based NANDA Nursing Care Plan for "${topicOrDiagnosis}".
Include: NANDA Nursing Diagnosis, Brief Pathophysiology, 2 SMART Expected Outcomes, 4 Nursing Interventions with detailed NCLEX rationales (labeled as Independent or Collaborative), and Evaluation Criteria.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: prompt,
      config: {
        systemInstruction: "You are a BSN Nursing Educator guiding clinical care plan construction.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            nandaDiagnosis: { type: Type.STRING },
            pathophysiology: { type: Type.STRING },
            expectedOutcomes: { type: Type.ARRAY, items: { type: Type.STRING } },
            interventions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  action: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                  type: { type: Type.STRING } // "Independent" or "Collaborative"
                },
                required: ["action", "rationale", "type"]
              }
            },
            evaluation: { type: Type.STRING }
          },
          required: ["nandaDiagnosis", "pathophysiology", "expectedOutcomes", "interventions", "evaluation"]
        }
      }
    });

    const carePlan = JSON.parse(response.text || "{}");
    res.json({ carePlan });
  } catch (error: any) {
    console.error("Error generating care plan:", error);
    res.status(500).json({ error: error.message || "Failed to generate care plan" });
  }
});

// 4. Summarize Notes & Clinical Pearls Endpoint
app.post("/api/ai/summarize-notes", async (req, res) => {
  try {
    const { notes } = req.body;
    if (!notes || notes.trim().length === 0) {
      return res.status(400).json({ error: "Notes text is required" });
    }

    const ai = getGeminiAi();
    if (!ai) {
      return res.status(500).json({ error: "Gemini API Key is not configured." });
    }

    const prompt = `Condense the following nursing study notes or clinical reflection into high-yield, bulleted NCLEX review pearls:

Notes:
"${notes}"`;

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: prompt,
      config: {
        systemInstruction: "You are a senior nursing preceptor. Summarize student notes into key clinical pearls and action items.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summaryBullets: { type: Type.ARRAY, items: { type: Type.STRING } },
            clinicalPearls: { type: Type.ARRAY, items: { type: Type.STRING } },
            keyTermsToRemember: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ["summaryBullets", "clinicalPearls"]
        }
      }
    });

    const summary = JSON.parse(response.text || "{}");
    res.json({ summary });
  } catch (error: any) {
    console.error("Error summarizing notes:", error);
    res.status(500).json({ error: error.message || "Failed to summarize notes" });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Nursing Student Daily Planner Server running on http://localhost:${PORT}`);
  });
}

startServer();
