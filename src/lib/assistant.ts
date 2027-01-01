// Turns a free-text request into one of the actions below. Keyword rules only: no outside AI service reads the text.
export type Intent =
  | { do: "find"; n: number; source: "companies" | "education"; q: string; city: string; category: string | null }
  | { do: "draft"; kind: "institution" | "supplier" | null; city: string } | { do: "report"; days: number } | { do: "campaign" } | { do: "run"; job: string } | { do: "pending" } | { do: "status" } | { do: "export" } | { do: "help" };

const CITIES = ["תל אביב - יפו", "ירושלים", "חיפה", "ראשון לציון", "פתח תקווה", "אשדוד", "נתניה", "באר שבע", "בני ברק", "חולון", "רמת גן", "אשקלון", "רחובות", "בת ים", "בית שמש", "כפר סבא", "הרצליה", "חדרה", "מודיעין-מכבים-רעות", "נצרת", "לוד", "רמלה", "רעננה", "מודיעין עילית", "ביתר עילית", "אלעד", "הוד השרון", "גבעתיים", "קרית גת", "נהריה", "עפולה", "קרית אתא", "יבנה", "אילת", "נס ציונה", "עכו", "רהט", "כרמיאל", "טבריה", "צפת", "נתיבות", "אופקים", "שדרות", "דימונה", "ערד", "אום אל-פחם", "טייבה", "שפרעם", "קרית שמונה", "זכרון יעקב"];
const ALIAS: Record<string, string> = { "תל אביב": "תל אביב - יפו", "מודיעין": "מודיעין-מכבים-רעות", "פתח תקוה": "פתח תקווה", "bnei brak": "בני ברק", "tel aviv": "תל אביב - יפו", "jerusalem": "ירושלים", "haifa": "חיפה" };
// Words in the request -> category and the word to look for in the company registry
const TOPICS: [RegExp, string, string][] = [
  [/ריהוט|רהיט|כיסא|שולחנ|furniture/i, "home", "ריהוט"], [/טקסטיל|ביגוד|אופנה|בגד|textile|cloth|fashion/i, "textile", "אופנה"], [/הנעלה|נעלי|shoe/i, "textile", "הנעלה"], [/מזון|אוכל|משקאות|food/i, "food", "מזון"], [/אלקטרוני|electronic/i, "electronics", "אלקטרוניקה"], [/מחשב|תוכנה|computer|software/i, "it", "מחשבים"],
  [/בנייה|בניה|קבלנ|construction/i, "construction", "בניה"], [/רפואי|medical/i, "medical", "ציוד רפואי"], [/רכב|vehicle|car /i, "transport", "רכב"], [/ניקיון|cleaning/i, "environment", "ניקיון"], [/יבוא|importer/i, "other", "יבוא"], [/צעצוע|toy/i, "education", "צעצועים"], [/תעשי|מכונות|industr/i, "industrial", "תעשיות"], [/חשמל|אנרגיה|energy/i, "energy", "חשמל"],
];
const JOBS: [RegExp, string][] = [[/איסוף|מכרזים|collect/i, "collect"], [/תרגום|translat/i, "translate"], [/התאמה|match/i, "matching"], [/התרא|notif|alert/i, "notify"], [/סגיר|תזכור|lifecycle/i, "lifecycle"]];

export function understand(text: string): Intent {
  const s = text.trim(), low = s.toLowerCase(), edu = /מוסד|בית ספר|בתי ספר|ישיב|גני ילדים|סמינר|חינוך|school|institution/i.test(s);
  const alias = Object.keys(ALIAS).find((a) => low.includes(a)), city = CITIES.find((c) => s.includes(c)) ?? (alias ? ALIAS[alias] : "");
  if (/דו["״']?ח|סיכום|report|summary/i.test(s)) return { do: "report", days: /חודש|month/i.test(s) ? 30 : /יומי|היום|day|today/i.test(s) ? 1 : 7 };
  if (/יצוא|ייצא|לייצא|csv|export/i.test(s)) return { do: "export" };
  if (/נסח|ניסוח|כתוב מייל|draft|write/i.test(s)) return { do: "draft", kind: edu ? "institution" : /ספק|חברות|supplier|compan/i.test(s) ? "supplier" : null, city };
  if (/קמפיין|שלח|תשלח|campaign|send/i.test(s)) return { do: "campaign" };
  if (/מצא|חפש|אתר לי|רשימ|find|search|list/i.test(s)) {
    const n = Math.min(100, Number(s.match(/\d+/)?.[0] ?? 20)), topic = TOPICS.find(([re]) => re.test(s));
    const quoted = s.match(/["״](.+?)["״]/)?.[1];
    return { do: "find", n, source: edu ? "education" : "companies", q: quoted ?? (edu ? "" : topic?.[2] ?? ""), city, category: edu ? "education" : topic?.[1] ?? null };
  }
  const job = /הפעל|הרץ|תריץ|run|start/i.test(s) && JOBS.find(([re]) => re.test(s));
  if (job) return { do: "run", job: job[1] };
  if (/ממתינ|לאישור|pending|approv/i.test(s)) return { do: "pending" };
  if (/מצב|סטטוס|כמה|status|how many/i.test(s)) return { do: "status" };
  return { do: "help" };
}
