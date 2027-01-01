import type { Locale } from "./i18n";

// Change this date whenever the text below changes. New sign-ups store the version they accepted.
export const TERMS_VERSION = "2027-01-01";
// Legal name and registration number of whoever runs the site. Israeli privacy law requires it in the notice.
export const OPERATOR = "";

type Section = [heading: string, ...body: (string | string[])[]];
export const LEGAL: Record<"terms" | "privacy", Record<Locale, Section[]>> = {
  terms: {
    he: [
      ["מה האתר עושה", "TenderStock Reels מציג עודפי סחורה, מכרזים ומכרזים שיתופיים, ומחבר בין ספקים לקונים ולמוסדות. האתר הוא לוח מודעות וכלי תקשורת. הוא לא צד לעסקאות, לא סוכן ולא נאמן, ולא מחזיק כספים או סחורה."],
      ["מי יכול להשתמש", "השימוש מיועד לעסקים ולמוסדות, ולבני 18 ומעלה שמוסמכים לפעול בשמם. יש למסור פרטים נכונים, לשמור על הסיסמה ולעדכן פרטים שהשתנו."],
      ["מכרזים ממקורות ציבוריים", "חלק מהמכרזים נאספים אוטומטית מאתרים רשמיים, כמו TED ו-mr.gov.il. ייתכנו טעויות, עיכובים או תרגום לא מדויק. הנוסח, התנאים והמועדים המחייבים הם אלה שבאתר המקור, ויש לבדוק אותם שם לפני הגשה."],
      ["פרסום מודעות", "מי שמפרסם מודעה אחראי לתוכן שלה ומצהיר שהוא רשאי למכור את הסחורה או לפרסם את המכרז, ושיש לו זכות להשתמש בתמונות ובסרטונים. אסור לפרסם:", ["תוכן כוזב, מטעה או לא חוקי", "סחורה גנובה, מזויפת או אסורה למכירה", "תוכן שפוגע בזכויות או בפרטיות של אחרים", "ספאם, או איסוף אוטומטי של מידע על משתמשים"], "התוכן נשאר שלכם. אתם מרשים לנו להציג, לתרגם ולעבד אותו כדי להפעיל את האתר, כל עוד הוא מפורסם."],
      ["בדיקה והסרה", "מודעות נבדקות אוטומטית, וחלקן ממתינות לאישור מנהל. אפשר להסיר מודעה או לחסום חשבון שמפר את התנאים. אפשר לערער דרך טופס יצירת הקשר."],
      ["הצעות ורכש שיתופי", "הצעות במכרזים שמפורסמים באתר נשארות חסויות מהמפרסם עד המועד האחרון או עד סגירת המכרז. במכרז שיתופי, הכמות שכל מוסד מצהיר עליה מוצגת כחלק מהסכום הכולל. בחירת זוכה באתר מתעדת את ההחלטה. החוזה עצמו, התשלום, האספקה והאחריות נקבעים ישירות בין הצדדים.", "גופים שחלים עליהם דיני מכרזים אחראים לוודא שהשימוש באתר מתאים לחובות שלהם."],
      ["אימות חברות", "הסימון \"מאומת\" אומר שמנהל האתר בדק פרטים שהחברה מסרה. הוא לא ערובה לאמינות, לאיכות או ליכולת כלכלית. בדקו כל צד לפני עסקה."],
      ["תשלום", "השימוש באתר כרגע ללא תשלום. אם יתווספו מסלולים בתשלום, נודיע מראש, ולא תחויבו בלי הסכמה מפורשת."],
      ["אחריות", "האתר ניתן כפי שהוא, וייתכנו תקלות והפסקות. במידה שהחוק מתיר, איננו אחראים לנזק שנגרם מעסקה בין משתמשים, מהסתמכות על מידע במודעה או ממועד שהוחמץ. אין בכך כדי לגרוע מזכויות שהחוק אינו מאפשר לוותר עליהן."],
      ["שינויים, דין וסיום", "אפשר למחוק את החשבון בכל עת מדף הפרופיל. אם נשנה את התנאים באופן מהותי, נודיע באתר לפני שהשינוי ייכנס לתוקף. על התנאים חל הדין הישראלי, והסמכות נתונה לבתי המשפט המוסמכים בישראל. אם יש סתירה בין השפות, הנוסח העברי קובע."],
    ],
    en: [
      ["What the site does", "TenderStock Reels shows surplus stock, tenders and group tenders, and connects suppliers with buyers and institutions. It is a notice board and a messaging tool. It is not a party to any deal, an agent or a trustee, and it holds no money or goods."],
      ["Who may use it", "The site is for businesses and institutions, and for people aged 18 or over who are authorised to act for them. Give correct details, protect your password and update details that change."],
      ["Tenders from public sources", "Some tenders are collected automatically from official sites such as TED and mr.gov.il. There may be errors, delays or inexact translations. The binding text, conditions and dates are those on the source site. Check them there before you submit."],
      ["Posting listings", "Whoever posts a listing is responsible for it, and confirms that they may sell the goods or publish the tender and have the right to use the photos and videos. Do not post:", ["false, misleading or illegal content", "stolen, counterfeit or prohibited goods", "content that breaches other people's rights or privacy", "spam, or automated collection of user data"], "Your content stays yours. You allow us to show, translate and process it to run the site for as long as it is published."],
      ["Review and removal", "Listings are checked automatically, and some wait for an administrator. A listing may be removed or an account blocked if it breaks these terms. You can appeal through the contact form."],
      ["Bids and group buying", "Bids on tenders published on this site stay hidden from the publisher until the deadline or until the tender is closed. In a group tender, each institution's stated quantity is shown as part of the total. Choosing a winner on the site records the decision. The contract, payment, delivery and warranty are agreed directly between the parties.", "Bodies that are subject to procurement law must make sure that using the site fits their duties."],
      ["Verified companies", "\"Verified\" means that an administrator checked details the company gave. It does not guarantee reliability, quality or financial standing. Check the other side before any deal."],
      ["Payment", "The site is currently free. If paid plans are added, we will announce them in advance, and you will not be charged without your clear consent."],
      ["Liability", "The site is provided as is, and faults and interruptions may occur. As far as the law allows, we are not liable for loss caused by a deal between users, by relying on a listing or by a missed deadline. Nothing here limits rights that the law does not allow you to waive."],
      ["Changes, law and ending", "You can delete your account at any time from your profile. If we make a material change to these terms, we will announce it on the site before it takes effect. Israeli law applies, and the competent courts in Israel have jurisdiction. If the language versions differ, the Hebrew version prevails."],
    ],
    ar: [
      ["ما الذي يقدمه الموقع", "يعرض TenderStock Reels فائض البضائع والمناقصات والمناقصات المشتركة، ويربط الموردين بالمشترين والمؤسسات. الموقع لوحة إعلانات وأداة تواصل. وهو ليس طرفًا في الصفقات ولا وكيلًا ولا أمينًا، ولا يحتفظ بأموال أو بضائع."],
      ["من يمكنه الاستخدام", "الموقع مخصص للشركات والمؤسسات ولمن بلغوا 18 عامًا فأكثر والمخولين بالتصرف باسمها. يجب تقديم بيانات صحيحة وحماية كلمة المرور وتحديث ما يتغير."],
      ["مناقصات من مصادر عامة", "تُجمع بعض المناقصات تلقائيًا من مواقع رسمية مثل TED و mr.gov.il. قد تحدث أخطاء أو تأخير أو ترجمة غير دقيقة. النص والشروط والمواعيد الملزمة هي الواردة في الموقع الأصلي، ويجب التحقق منها هناك قبل التقديم."],
      ["نشر الإعلانات", "الناشر مسؤول عن محتوى إعلانه، ويقر بأن له الحق في بيع البضاعة أو نشر المناقصة وفي استخدام الصور والمقاطع. يُمنع نشر:", ["محتوى كاذب أو مضلل أو غير قانوني", "بضائع مسروقة أو مقلدة أو محظورة", "محتوى ينتهك حقوق الآخرين أو خصوصيتهم", "رسائل مزعجة أو جمع آلي لبيانات المستخدمين"], "يبقى المحتوى ملكًا لك. وتسمح لنا بعرضه وترجمته ومعالجته لتشغيل الموقع ما دام منشورًا."],
      ["المراجعة والإزالة", "تُفحص الإعلانات تلقائيًا، وينتظر بعضها موافقة المدير. يمكن إزالة إعلان أو حظر حساب يخالف الشروط. ويمكن الاعتراض عبر نموذج الاتصال."],
      ["العروض والشراء المشترك", "تبقى العروض على المناقصات المنشورة في الموقع مخفية عن الناشر حتى الموعد النهائي أو إغلاق المناقصة. في المناقصة المشتركة تظهر كمية كل مؤسسة ضمن المجموع. اختيار الفائز في الموقع يوثق القرار. أما العقد والدفع والتسليم والضمان فتُحدد مباشرة بين الأطراف.", "على الجهات الخاضعة لقوانين المناقصات التأكد من أن استخدام الموقع يلائم واجباتها."],
      ["توثيق الشركات", "تعني علامة \"موثّق\" أن مدير الموقع فحص بيانات قدمتها الشركة. وهي لا تضمن الموثوقية أو الجودة أو القدرة المالية. تحقق من الطرف الآخر قبل أي صفقة."],
      ["الدفع", "استخدام الموقع مجاني حاليًا. إذا أضيفت خطط مدفوعة فسنعلن عنها مسبقًا، ولن تُفرض عليك رسوم دون موافقة صريحة."],
      ["المسؤولية", "يُقدم الموقع كما هو، وقد تحدث أعطال وانقطاعات. بقدر ما يسمح القانون، لسنا مسؤولين عن ضرر ناتج عن صفقة بين المستخدمين أو عن الاعتماد على إعلان أو عن موعد فائت. ولا يمس ذلك حقوقًا لا يجيز القانون التنازل عنها."],
      ["التغييرات والقانون والإنهاء", "يمكنك حذف حسابك في أي وقت من صفحة الملف. إذا أجرينا تغييرًا جوهريًا على الشروط فسنعلنه في الموقع قبل سريانه. يسري القانون الإسرائيلي، والاختصاص للمحاكم المختصة في إسرائيل. عند اختلاف اللغات يُعتمد النص العبري."],
    ],
  },
  privacy: {
    he: [
      ["איזה מידע נאסף", ["חשבון: שם, אימייל וסיסמה מוצפנת. טלפון, רק אם בחרתם למסור", "פרופיל חברה: שם, סוג, עיר, תחומים, אישורים ולוגו", "פעילות: מודעות, קבצים, פניות, הודעות, הצעות, הצטרפות למכרזים, עסקאות ושמירות", "העדפות והתראות: תחומי עניין, ומזהה מכשיר או חשבון Telegram אם הפעלתם התראות", "מידע טכני: כתובת IP, סוג דפדפן ויומני שגיאות, דרך ספקי האירוח", "פניות: מה שכותבים בטופס יצירת הקשר"]],
      ["האם חובה למסור מידע", "אין חובה חוקית למסור מידע. אפשר לצפות בפיד בלי חשבון. בלי שם ואימייל אי אפשר להירשם, ובלי פרופיל חברה אי אפשר לפרסם, להציע או להצטרף."],
      ["למה משתמשים בו", "כדי להפעיל את החשבון, להציג מודעות, לחבר בין הצדדים, להתאים את הפיד וההתראות, למנוע שימוש לרעה, לתמוך במשתמשים ולעמוד בדרישות החוק. איננו מוכרים מידע אישי ואיננו מציגים פרסום מבוסס מעקב."],
      ["מה רואים אחרים", "שם החברה, העיר, התחומים, סימון האימות והמודעות גלויים לכולם. כשאתם מביעים עניין או מגישים הצעה, הצד השני רואה את שם החברה או את שמכם ואת מה שכתבתם. אימייל וטלפון לא מוצגים למשתמשים אחרים. מנהלי האתר רואים פרטי חשבון, מודעות, עסקאות ופניות לצורך ניהול ובטיחות."],
      ["למי המידע נמסר", "לספקים שמפעילים את האתר עבורנו, ורק לצורך זה:", ["Supabase: בסיס נתונים, התחברות וקבצים, בשרתים באירלנד", "Vercel: אירוח האתר, בשרתים בארצות הברית", "שירות ההתראות של הדפדפן שלכם, אם הפעלתם התראות במכשיר", "שירותים שיופעלו רק לפי הצורך: Resend למיילים, Telegram להתראות, DeepL לתרגום מודעות ו-PostHog לסטטיסטיקת שימוש"], "מידע יימסר גם לרשות מוסמכת כשהחוק מחייב זאת. חלק מהספקים מעבדים מידע מחוץ לישראל."],
      ["החלטות אוטומטיות", "סדר הפיד וההתראות נקבעים לפי ההעדפות שלכם. מודעות נסרקות אוטומטית לפי מילים, פרטי קשר בטקסט ותמונות חסרות, ומודעה שסומנה עוברת לבדיקה של אדם."],
      ["שמירה בדפדפן", "האתר שומר בדפדפן את פרטי ההתחברות ואת בחירת התצוגה הבהירה או הכהה. אין עוגיות פרסום. דחיסת תמונות ויצירת סרטונים נעשות במכשיר שלכם, והדחיסה מסירה מהתמונה את נתוני המיקום."],
      ["כמה זמן נשמר המידע", "כל עוד החשבון פעיל. מחיקת החשבון מוחקת את הפרופיל, החברה, המודעות, ההודעות והקבצים. סכומי עסקאות נשארים בלי זיהוי של החברה שנמחקה, לצורך סטטיסטיקה. פניות מטופס יצירת הקשר נשמרות עד 12 חודשים. גיבויים ויומנים אצל הספקים נמחקים לפי לוחות הזמנים שלהם."],
      ["הזכויות שלכם", "אתם זכאים לעיין במידע שנשמר עליכם, לתקן אותו ולבקש את מחיקתו. רוב הפרטים ניתנים לעריכה בפרופיל, ושם אפשר גם למחוק את החשבון. לכל בקשה אחרת בחרו בנושא \"פרטיות ומידע אישי\" בטופס יצירת הקשר. אפשר גם לפנות לרשות להגנת הפרטיות."],
      ["אבטחה", "התקשורת מוצפנת, והגישה לכל טבלה מוגבלת לפי הרשאות. אין מערכת חסינה לגמרי. אם יקרה אירוע אבטחה חמור, נפעל ונודיע כפי שהחוק דורש."],
      ["קטינים ושינויים", "האתר לא מיועד למי שגילם מתחת ל-18. אם המדיניות תשתנה באופן מהותי, נודיע על כך באתר."],
    ],
    en: [
      ["What we collect", ["Account: name, email and an encrypted password. Phone, only if you choose to give it", "Company profile: name, type, city, fields, certifications and logo", "Activity: listings, files, interests, messages, bids, group tenders joined, deals and saved items", "Preferences and alerts: what you look for, and a device or Telegram identifier if you turn on alerts", "Technical data: IP address, browser type and error logs, through our hosting providers", "Requests: what you write in the contact form"]],
      ["Do you have to give it", "No law requires you to give this information. You can view the feed without an account. Without a name and email you cannot sign up, and without a company profile you cannot post, bid or join."],
      ["Why we use it", "To run your account, show listings, connect the two sides, fit the feed and alerts to you, prevent abuse, support users and meet legal duties. We do not sell personal information or show advertising based on tracking."],
      ["What others see", "Company name, city, fields, verification and listings are public. When you show interest or bid, the other side sees your company name or your name, and what you wrote. Email and phone are not shown to other users. Administrators see account details, listings, deals and requests to manage the site and keep it safe."],
      ["Who receives it", "Providers that run the site for us, and only for that purpose:", ["Supabase: database, sign-in and files, on servers in Ireland", "Vercel: site hosting, on servers in the United States", "Your browser's push service, if you turn on device alerts", "Services switched on only when needed: Resend for email, Telegram for alerts, DeepL for translating listings and PostHog for usage statistics"], "We also give information to an authority when the law requires it. Some providers process information outside Israel."],
      ["Automatic decisions", "Your preferences set the order of the feed and your alerts. Listings are scanned automatically for certain words, contact details in the text and missing photos. A flagged listing is reviewed by a person."],
      ["Storage in your browser", "The site keeps your sign-in and your light or dark choice in the browser. There are no advertising cookies. Photo compression and video making happen on your device, and compression removes location data from the photo."],
      ["How long we keep it", "For as long as your account is active. Deleting the account deletes your profile, company, listings, messages and files. Deal amounts remain for statistics, without identifying the deleted company. Contact requests are kept for up to 12 months. Providers delete backups and logs on their own schedules."],
      ["Your rights", "You may see the information we hold about you, correct it and ask us to delete it. You can edit most details in your profile, and delete your account there. For anything else, choose \"Privacy and personal data\" in the contact form. You can also contact the Israeli Privacy Protection Authority."],
      ["Security", "Traffic is encrypted, and access to every table is limited by permissions. No system is completely secure. If a serious security incident happens, we will act and notify as the law requires."],
      ["Minors and changes", "The site is not meant for anyone under 18. If this policy changes in a material way, we will announce it on the site."],
    ],
    ar: [
      ["ما البيانات التي نجمعها", ["الحساب: الاسم والبريد وكلمة مرور مشفرة. والهاتف فقط إذا اخترت تقديمه", "ملف الشركة: الاسم والنوع والمدينة والمجالات والشهادات والشعار", "النشاط: الإعلانات والملفات والاهتمامات والرسائل والعروض والانضمام إلى المناقصات والصفقات والمحفوظات", "التفضيلات والتنبيهات: ما يهمك، ومعرّف الجهاز أو Telegram إذا فعّلت التنبيهات", "بيانات تقنية: عنوان IP ونوع المتصفح وسجلات الأخطاء عبر مزودي الاستضافة", "الطلبات: ما تكتبه في نموذج الاتصال"]],
      ["هل تقديم البيانات إلزامي", "لا يوجد واجب قانوني بتقديم البيانات. يمكن تصفح الفرص دون حساب. دون اسم وبريد لا يمكن التسجيل، ودون ملف شركة لا يمكن النشر أو تقديم عرض أو الانضمام."],
      ["لماذا نستخدمها", "لتشغيل الحساب وعرض الإعلانات وربط الطرفين وملاءمة الفرص والتنبيهات ومنع إساءة الاستخدام ودعم المستخدمين والوفاء بالقانون. لا نبيع البيانات الشخصية ولا نعرض إعلانات مبنية على التتبع."],
      ["ما يراه الآخرون", "اسم الشركة والمدينة والمجالات وعلامة التوثيق والإعلانات متاحة للجميع. عند إبداء اهتمام أو تقديم عرض يرى الطرف الآخر اسم شركتك أو اسمك وما كتبته. لا يظهر البريد والهاتف للمستخدمين الآخرين. ويرى مديرو الموقع بيانات الحساب والإعلانات والصفقات والطلبات لأغراض الإدارة والسلامة."],
      ["من يتلقى البيانات", "مزودون يشغلون الموقع لنا، ولهذا الغرض فقط:", ["Supabase: قاعدة البيانات وتسجيل الدخول والملفات، على خوادم في أيرلندا", "Vercel: استضافة الموقع، على خوادم في الولايات المتحدة", "خدمة التنبيهات في متصفحك إذا فعّلت تنبيهات الجهاز", "خدمات تُفعّل عند الحاجة فقط: Resend للبريد و Telegram للتنبيهات و DeepL لترجمة الإعلانات و PostHog لإحصاءات الاستخدام"], "كما تُقدم البيانات إلى سلطة مختصة عندما يلزم القانون بذلك. يعالج بعض المزودين البيانات خارج إسرائيل."],
      ["القرارات الآلية", "تحدد تفضيلاتك ترتيب الفرص والتنبيهات. تُفحص الإعلانات آليًا بحثًا عن كلمات معينة وبيانات اتصال في النص وصور ناقصة، ويراجع شخص الإعلان الذي وُضعت عليه علامة."],
      ["التخزين في المتصفح", "يحفظ الموقع في المتصفح تسجيل دخولك واختيارك للمظهر الفاتح أو الداكن. لا توجد ملفات تعريف إعلانية. يتم ضغط الصور وإنشاء المقاطع على جهازك، ويزيل الضغط بيانات الموقع من الصورة."],
      ["مدة الاحتفاظ", "ما دام الحساب نشطًا. حذف الحساب يحذف الملف والشركة والإعلانات والرسائل والملفات. تبقى مبالغ الصفقات للإحصاء دون تعريف الشركة المحذوفة. وتُحفظ رسائل نموذج الاتصال حتى 12 شهرًا. ويحذف المزودون النسخ الاحتياطية والسجلات وفق جداولهم."],
      ["حقوقك", "يحق لك الاطلاع على بياناتك وتصحيحها وطلب حذفها. يمكن تعديل معظمها في الملف، وهناك يمكن حذف الحساب. لأي طلب آخر اختر \"الخصوصية والبيانات الشخصية\" في نموذج الاتصال. ويمكنك أيضًا التوجه إلى سلطة حماية الخصوصية في إسرائيل."],
      ["الأمان", "الاتصال مشفر، والوصول إلى كل جدول محدود بالصلاحيات. لا يوجد نظام آمن تمامًا. إذا وقع حادث أمني خطير فسنتصرف ونبلغ وفق القانون."],
      ["القاصرون والتغييرات", "الموقع غير مخصص لمن هم دون 18 عامًا. إذا تغيرت السياسة تغيرًا جوهريًا فسنعلن ذلك في الموقع."],
    ],
  },
};
