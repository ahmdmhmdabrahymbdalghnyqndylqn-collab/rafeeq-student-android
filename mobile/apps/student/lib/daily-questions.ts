export type DailyTrack = 'literary' | 'scientific' | 'math';
export type Language = 'ar' | 'en' | 'fr';
export type DailyQuestion = {
  subject: string;
  prompt: string;
  options: string[];
  correct: number;
  explanation: string;
};
export const trackNames = {
  literary: { ar: 'أدبي', en: 'Literary', fr: 'Lettres' },
  scientific: { ar: 'علمي', en: 'Scientific', fr: 'Sciences' },
  math: { ar: 'رياضي', en: 'Mathematics', fr: 'Mathématiques' },
};

// Each track uses subjects present in both the Egyptian and Jordanian catalog.
// Keep the answer key and numerical parameters invariant across translations.
export function makeDailyQuestion(
  track: DailyTrack,
  day: string,
  user: string,
  lang: Language,
): DailyQuestion {
  const t = (ar: string, en: string, fr: string) => ({ ar, en, fr })[lang];
  const geo = t('الجغرافيا', 'Geography', 'Géographie'),
    history = t('التاريخ', 'History', 'Histoire'),
    math = t('الرياضيات', 'Mathematics', 'Mathématiques'),
    bio = t('الأحياء', 'Biology', 'Biologie'),
    chem = t('الكيمياء', 'Chemistry', 'Chimie'),
    physics = t('الفيزياء', 'Physics', 'Physique');
  const index =
    Math.floor(Date.parse(day) / 86400000) +
    Array.from(user).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 10007, 0);
  const n = 3 + (Math.floor(index / 8) % 97);
  const q = (
    subject: string,
    prompt: string,
    answers: (number | string)[],
    explanation: string,
  ): DailyQuestion => {
    const order = [0, 1, 2, 3];
    let seed = index * 7919;
    for (let i = 3; i > 0; i--) {
      seed = (seed * 48271) % 2147483647;
      const j = seed % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    return {
      subject,
      prompt,
      options: order.map((i) => String(answers[i])),
      correct: order.indexOf(0),
      explanation,
    };
  };
  const calc = (formula: string) =>
    t(
      'نحسب أولًا الكمية المؤثرة ثم نعوّض',
      'Using the adjusted quantity',
      'En tenant compte de la variation',
    ) +
    '\n' +
    formula;
  const a = 1900 + n,
    b = a + 6;
  if (track === 'literary') {
    switch (index % 8) {
      case 0:
        return q(
          geo,
          t(
            `مساحة حوض على خريطة مقياسها 1:200000 هي ${n * 5} سم². بعد استبعاد 20% محميات، كم كم² تبقى؟`,
            `A basin covers ${n * 5} cm² on a 1:200000 map. Excluding 20% as reserves, how many km² remain?`,
            `Un bassin couvre ${n * 5} cm² au 1:200000. Après exclusion de 20 % de réserves, combien de km² restent ?`,
          ),
          [16 * n, 8 * n, 20 * n, 4 * n],
          calc(`1 cm = 2 km → 1 cm² = 4 km²\n${5 * n} × 4 × 0.8 = ${16 * n} km²`),
        );
      case 1:
        return q(
          geo,
          t(
            `إقليم سكانه ${n * 10000} زادوا 7% إجمالًا. المواليد 31 والوفيات 11 بالألف من سكان البداية. ما صافي الهجرة؟`,
            `Population starts at ${n * 10000} and grows 7%. Births and deaths per thousand of the initial population are 31 and 11. Find net migration.`,
            `La population initiale de ${n * 10000} croît de 7 %. Natalité et mortalité sont de 31 et 11 pour mille de la population initiale. Quel est le solde migratoire ?`,
          ),
          [500 * n, 700 * n, 200 * n, 900 * n],
          calc(`31‰ − 11‰ = 2%\n${10000 * n} × (7% − 2%) = ${500 * n}`),
        );
      case 2:
        return q(
          history,
          t(
            `صدر قانون سنة ${a}. يحتوي نص منسوب لتلك السنة على اقتباس من تعليق كُتب سنة ${b}. ما الاستنتاج الأدق؟`,
            `A law dates to ${a}. A text attributed to that year quotes a commentary written in ${b}. What follows?`,
            `Une loi date de ${a}. Un texte attribué à cette année cite un commentaire de ${b}. Que déduire ?`,
          ),
          [
            t(
              `الصيغة الحالية تعود إلى ${b} أو بعده`,
              `The present version dates to ${b} or later`,
              `La version actuelle date de ${b} ou après`,
            ),
            t('القانون مزوّر', 'The law is forged', 'La loi est fausse'),
            t('المؤلف مجهول حتمًا', 'The author must be unknown', 'L’auteur est forcément inconnu'),
            t(`صدر القانون في ${b}`, `The law dates to ${b}`, `La loi date de ${b}`),
          ],
          t(
            'الاقتباس يحدد أقدم تاريخ محتمل لهذه النسخة فقط، فقد يكون إضافة لاحقة.',
            'The quotation dates this version only. It could be a later insertion.',
            'La citation date cette version seulement. Elle peut être un ajout tardif.',
          ),
        );
      case 3:
        return q(
          geo,
          t(
            `طائرة تغادر خط طول ${n}° شرقًا عند 22:30 وتصل خط ${n + 45}° شرقًا بعد 4 ساعات. ما الوقت الشمسي المحلي للوصول في اليوم التالي؟`,
            `Departure at 22:30 from ${n}°E, arrival at ${n + 45}°E after 4 hours. Find next day’s local solar arrival time.`,
            `Départ à 22 h 30 de ${n}° E vers ${n + 45}° E. Après 4 h de vol, quelle heure solaire locale est-il le lendemain ?`,
          ),
          ['05:30', '02:30', '03:30', '01:30'],
          calc('45° ÷ 15°/h = +3 h\n22:30 + 4 h + 3 h = 05:30'),
        );
      case 4:
        return q(
          geo,
          t(
            `الكثافة العامة ${3 * n} نسمة/كم². الأرض المزروعة 20% من المساحة، والعاملون بالزراعة 40% من السكان. كم عاملًا زراعيًا لكل كم² مزروع؟`,
            `Density is ${3 * n} residents/km². Cropland occupies 20% of land and farm workers form 40% of residents. Workers per km² of cropland?`,
            `Densité de ${3 * n} habitants/km². Les cultures occupent 20 % du sol, les agriculteurs représentent 40 % de la population. Combien par km² cultivé ?`,
          ),
          [6 * n, 15 * n, 3 * n, 12 * n],
          calc(`${3 * n} × 0.40 ÷ 0.20 = ${6 * n}`),
        );
      case 5:
        return q(
          history,
          t(
            `ارتفعت حصيلة ضريبة ثابتة النسبة من ${4 * n} إلى ${6 * n} مليونًا بين ${a} و${b}. زادت الأسعار 25% والسكان 20%. كيف تغيّرت الحصيلة الحقيقية للفرد؟`,
            `Tax receipts rose from ${4 * n} to ${6 * n} million in ${a}–${b}. Prices rose 25% and population 20%. Change in real receipts per capita?`,
            `De ${a} à ${b}, les recettes passent de ${4 * n} à ${6 * n} millions. Prix +25 %, population +20 %. Variation réelle par habitant ?`,
          ),
          ['0%', '+5%', '+20%', '−5%'],
          calc(`(${6 * n} ÷ ${4 * n}) ÷ (1.25 × 1.20) = 1`),
        );
      case 6:
        return q(
          geo,
          t(
            `سقط ${n * 10} مم مطر على حوض مساحته 20 كم². يتسرّب 30% ويتبخر 20% من الباقي. ما حجم الجريان بالمتر المكعب؟`,
            `Rainfall is ${n * 10} mm over 20 km². 30% infiltrates and 20% of the remainder evaporates. Runoff in m³?`,
            `Pluie de ${10 * n} mm sur 20 km². 30 % s’infiltrent et 20 % du reste s’évaporent. Ruissellement en m³ ?`,
          ),
          [112000 * n, 100000 * n, 140000 * n, 160000 * n],
          calc(`${10 * n}/1000 × 20 000 000 × 0.7 × 0.8 = ${112000 * n}`),
        );
      default:
        return q(
          geo,
          t(
            `يبلغ طول طريق جبلي على خريطة 1:50000 نحو ${n} سم. إذا كان فرق الارتفاع ${25 * n} مترًا، فما متوسط الانحدار بالنسبة للمسافة الأفقية؟`,
            `A mountain road spans ${n} cm on a 1:50000 map and rises ${25 * n} m. Mean gradient relative to horizontal distance?`,
            `Une route mesure ${n} cm au 1:50000 et monte de ${25 * n} m. Pente moyenne par rapport à la distance horizontale ?`,
          ),
          ['5%', '0.5%', '2.5%', '50%'],
          calc(`${25 * n} ÷ (${n} × 500) × 100 = 5%`),
        );
    }
  }
  if (track === 'math') {
    const r = n + 2;
    switch (index % 8) {
      case 0:
        return q(
          math,
          t(
            `جذرا معادلة مجموعهما ${n} وحاصل ضربهما −2. ما مجموع مكعبيهما؟`,
            `Two roots sum to ${n} and multiply to −2. Sum of their cubes?`,
            `Deux racines ont pour somme ${n} et pour produit −2. Somme de leurs cubes ?`,
          ),
          [n ** 3 + 6 * n, n ** 3 - 6 * n, n ** 3 + 2 * n, n ** 3],
          calc(`x³ + y³ = (x+y)³ − 3xy(x+y) = ${n}³ + 6×${n}`),
        );
      case 1:
        return q(
          math,
          t(
            `من ${r} طلاب بينهم شقيقان، كم لجنة من ثلاثة تضم شقيقًا واحدًا بالضبط؟`,
            `Among ${r} students are two siblings. How many committees of three include exactly one sibling?`,
            `Parmi ${r} élèves, deux sont frères. Combien de comités de trois contiennent exactement un frère ?`,
          ),
          [n * (n - 1), (n * (n - 1)) / 2, n * (n + 1), n * n],
          calc(`2 × C(${n},2) = ${n} × ${n - 1}`),
        );
      case 2:
        return q(
          math,
          t(
            `ما قيمة k حتى يمس المستقيم y = ${2 * n}x + k المنحنى y = x² + 2؟`,
            `Find k for y = ${2 * n}x + k to be tangent to y = x² + 2.`,
            `Pour quel k la droite y = ${2 * n}x + k est-elle tangente à y = x² + 2 ?`,
          ),
          [2 - n * n, n * n + 2, -n * n, n * n - 2],
          calc(`2x = ${2 * n} → x = ${n}\nk = x² + 2 − ${2 * n}x = ${2 - n * n}`),
        );
      case 3:
        return q(
          math,
          t(
            `متتالية حسابية حدها الثالث ${n + 6} وحدها الثامن ${n + 21}. ما مجموع أول 20 حدًا؟`,
            `An arithmetic sequence has terms a₃ = ${n + 6}, a₈ = ${n + 21}. Sum of the first 20 terms?`,
            `Suite arithmétique telle que a₃ = ${n + 6}, a₈ = ${n + 21}. Somme des 20 premiers termes ?`,
          ),
          [20 * n + 570, 20 * n + 600, 20 * n + 540, 20 * n + 630],
          calc(`d = 15/5 = 3 → a₁ = ${n}\nS₂₀ = 10 × (2 × ${n} + 19 × 3)`),
        );
      case 4:
        return q(
          math,
          t(
            `كم عدد الحلول الصحيحة غير السالبة للمعادلة x + y + z = ${n} إذا كان x ≥ 2؟`,
            `How many nonnegative integer solutions satisfy x + y + z = ${n} and x ≥ 2?`,
            `Combien de solutions entières non négatives pour x + y + z = ${n} avec x ≥ 2 ?`,
          ),
          [(n * (n - 1)) / 2, (n * (n + 1)) / 2, ((n + 1) * (n + 2)) / 2, ((n - 1) * (n - 2)) / 2],
          calc(`u = x − 2 → u + y + z = ${n - 2}\nC(${n - 2}+2,2) = ${(n * (n - 1)) / 2}`),
        );
    }
  }
  switch (index % 8) {
    case 0:
      return q(
        bio,
        t(
          `في تزاوج AaBb × AaBb مع استقلال الجينين وسيادة تامة، من بين ${9 * n} فردًا يُظهرون الصفتين السائدتين كم يُتوقع أن يكونوا AaBb؟`,
          `AaBb × AaBb, independent genes and complete dominance. Of ${9 * n} offspring showing both dominant traits, how many are expected to be AaBb?`,
          `AaBb × AaBb, gènes indépendants et dominance complète. Sur ${9 * n} descendants aux deux phénotypes dominants, combien attend-on de AaBb ?`,
        ),
        [4 * n, 2 * n, 3 * n, n],
        calc(`P(Aa | A–) = 2/3\n${9 * n} × (2/3)² = ${4 * n}`),
      );
    case 1:
      return q(
        chem,
        t(
          `خلطنا ${3 * n} مل من HCl بتركيز 0.2 مول/لتر مع ${n} مل من NaOH بتركيز 0.4 مول/لتر. تركيز +H النهائي بالمول/لتر مع جمع الحجمين؟`,
          `Mix ${3 * n} mL 0.2 M HCl with ${n} mL 0.4 M NaOH. Assuming additive volumes, final [H⁺] in M?`,
          `Mélange de ${3 * n} mL de HCl 0,2 M et ${n} mL de NaOH 0,4 M. Volumes additifs. [H⁺] finale en M ?`,
        ),
        ['0.05', '0.10', '0.20', '0.025'],
        calc(`(${3 * n} × 0.2 − ${n} × 0.4) ÷ ${4 * n} = 0.05 M`),
      );
    case 2:
      return q(
        bio,
        t(
          `في جماعة متزنة وراثيًا عددها ${100 * n}، يظهر مرض متنحٍ لدى 4%. كم حاملًا سليمًا للمرض يُتوقع؟`,
          `In a Hardy–Weinberg population of ${100 * n}, 4% show a recessive disorder. Expected healthy carriers?`,
          `Dans une population de ${100 * n} à l’équilibre de Hardy-Weinberg, 4 % sont atteints d’une maladie récessive. Nombre de porteurs sains ?`,
        ),
        [32 * n, 16 * n, 20 * n, 64 * n],
        calc(`q² = 0.04 → q = 0.2, p = 0.8\n2pq × ${100 * n} = ${32 * n}`),
      );
    case 3:
      return q(
        physics,
        t(
          `جسم بدأ من السكون. تسارع 2 م/ث² لمدة ${n} ثوانٍ ثم تباطأ بمعدل 4 م/ث² حتى السكون. المسافة الكلية بالمتر؟`,
          `From rest, accelerate at 2 m/s² for ${n} s, then decelerate at 4 m/s² to rest. Total distance in metres?`,
          `Du repos, accélération à 2 m/s² pendant ${n} s, puis freinage à 4 m/s² jusqu’à l’arrêt. Distance totale en mètres ?`,
        ),
        [1.5 * n * n, n * n, 2 * n * n, 3 * n * n],
        calc(`v = ${2 * n} m/s\ns = ½ × ${2 * n} × (${n} + ${n / 2})`),
      );
    case 4:
      return q(
        bio,
        t(
          `تضاعفت جزيئات DNA ثقيلة شبه محافظ في وسط خفيف ثلاث دورات. إذا بدأنا بـ ${n} جزيئات فكم جزيئًا خفيفًا بالكامل ينتج؟`,
          `Starting with ${n} heavy DNA molecules, three semiconservative replication rounds occur in light medium. How many fully light molecules result?`,
          `Au départ ${n} molécules d’ADN lourd. Après trois réplications semi-conservatives en milieu léger, combien sont entièrement légères ?`,
        ),
        [6 * n, 2 * n, 4 * n, 7 * n],
        t(
          'كل شريط أصلي يبقى في جزيء هجين واحد.',
          'Each original strand persists in one hybrid molecule.',
          'Chaque brin initial reste dans une molécule hybride.',
        ) + `\n${n} × (2³ − 2) = ${6 * n}`,
      );
    case 5:
      return q(
        physics,
        t(
          `مقاومتان 3 و6 أوم على التوازي متصلتان على التوالي بمقاومة 2 أوم. جهد المصدر المثالي ${4 * n} فولت. قدرة مقاومة 2 أوم بالواط؟`,
          `3 Ω and 6 Ω in parallel, in series with 2 Ω. Ideal supply ${4 * n} V. Power in the 2 Ω resistor in W?`,
          `3 Ω et 6 Ω en parallèle, en série avec 2 Ω. Source idéale de ${4 * n} V. Puissance dans les 2 Ω en W ?`,
        ),
        [2 * n * n, 4 * n * n, n * n, 8 * n * n],
        calc(`R = 2 + (3×6)/(3+6) = 4 Ω\nI = ${n} A → P = I² × 2`),
      );
    case 6:
      return q(
        chem,
        t(
          `تفاعل ${3 * n} مول H₂ مع ${n} مول O₂ لتكوين الماء بمردود 75%. كتلة الماء بالغرام إذا كانت كتلته المولية 18؟`,
          `${3 * n} mol H₂ and ${n} mol O₂ yield water at 75% efficiency. Mass in g for molar mass 18 g/mol?`,
          `${3 * n} mol de H₂ et ${n} mol de O₂ donnent de l’eau avec 75 % de rendement. Masse en g si M = 18 g/mol ?`,
        ),
        [27 * n, 36 * n, 18 * n, 40.5 * n],
        calc(`2H₂ + O₂ → 2H₂O\n2 × ${n} × 18 × 0.75 = ${27 * n} g`),
      );
    default:
      return q(
        physics,
        t(
          `رُفع جسم كتلته ${n} كغ مسافة 6 م بسرعة ثابتة خلال 3 ثوانٍ بآلة كفاءتها 80%. إذا كان g = 10 فما قدرة الدخل بالواط؟`,
          `A motor lifts ${n} kg through 6 m at constant speed in 3 s with 80% efficiency. Input power in W for g = 10?`,
          `Un moteur soulève ${n} kg de 6 m à vitesse constante en 3 s avec 80 % de rendement. Puissance absorbée en W si g = 10 ?`,
        ),
        [25 * n, 16 * n, 20 * n, 75 * n],
        calc(`P = mgh/(tη) = ${n} × 10 × 6 ÷ (3 × 0.8)`),
      );
  }
}
