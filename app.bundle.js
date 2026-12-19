const STORE_KEY = "fmz-coach-app-v1";
const REMEMBER_KEY = "fmz-remember-login";
const REMEMBER_DETAILS_KEY = "fmz-remembered-account";
const APP_AUTH_REDIRECT_URL = "https://appfmz.nl";
const PASSWORD_RESET_REDIRECT_URL = APP_AUTH_REDIRECT_URL;
const FMZ_LOGO_FILE = "fit-met-zorge-logo.png";
const FMZ_INVOICE_LOGO_URL = `${APP_AUTH_REDIRECT_URL}/${FMZ_LOGO_FILE}`;
const INITIAL_AUTH_LINK_TYPE = (() => {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const search = new URLSearchParams(window.location.search);
  return (hash.get("type") || search.get("type") || "").toLowerCase();
})();
const FMZ_CONFIG = window.FMZ_CONFIG || {};
const SUPABASE_URL = String(FMZ_CONFIG.SUPABASE_URL || "").trim();
const SUPABASE_ANON_KEY = String(FMZ_CONFIG.SUPABASE_ANON_KEY || "").trim();
const INVITE_FUNCTION_NAME = FMZ_CONFIG.INVITE_FUNCTION_NAME || "invite-client";
const HAS_ONLINE_CONFIG = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && window.supabase?.createClient);

const authStorage = {
  getItem(key) {
    try {
      return localStorage.getItem(key) || sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      const remember = localStorage.getItem(REMEMBER_KEY) !== "false";
      const target = remember ? localStorage : sessionStorage;
      const other = remember ? sessionStorage : localStorage;
      target.setItem(key, value);
      other.removeItem(key);
    } catch {
      // If storage is blocked, Supabase simply cannot persist the session.
    }
  },
  removeItem(key) {
    try {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    } catch {
      // Ignore cleanup failures.
    }
  }
};

const supabaseClient = HAS_ONLINE_CONFIG
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true,
        storage: authStorage
      }
    })
  : null;

let onlineProfile = null;
let onlineReady = false;
let onlineErrorMessage = "";
let hydratingFromCloud = false;
let cloudSaveTimer = null;
let passwordSetupRequired = false;
let passwordSetupContext = "";
let navMenuOpen = false;

window.addEventListener("error", (event) => {
  showRuntimeError(event.message || "Onbekende fout");
});

window.addEventListener("unhandledrejection", (event) => {
  showRuntimeError(event.reason?.message || String(event.reason || "Onbekende fout"));
});

function showRuntimeError(message) {
  const existing = document.querySelector(".runtime-error");
  if (existing) {
    existing.textContent = `App fout: ${message}`;
    return;
  }
  const box = document.createElement("div");
  box.className = "runtime-error";
  box.textContent = `App fout: ${message}`;
  document.body.prepend(box);
}

const DAYS = ["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"];

const EXERCISE_IMAGE_FALLBACK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 260'%3E%3Crect width='360' height='260' rx='28' fill='%23eef2f5'/%3E%3Ccircle cx='115' cy='92' r='34' fill='%2318232f' opacity='.32'/%3E%3Cpath d='M72 185c48-58 108-58 168 0' fill='none' stroke='%2318232f' stroke-width='18' stroke-linecap='round' opacity='.32'/%3E%3Ctext x='180' y='225' text-anchor='middle' font-family='Arial' font-size='22' font-weight='700' fill='%2371808f'%3EVoeg oefeningfoto toe%3C/text%3E%3C/svg%3E";

const DEFAULT_EXERCISE_LIBRARY = [
  ["Bench Press", "Borst", "Barbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Barbell-Bench-Press.gif"],
  ["Incline Barbell Bench Press", "Borst", "Barbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Incline-Barbell-Bench-Press.gif"],
  ["Incline Dumbbell Press", "Borst", "Dumbbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Incline-Dumbbell-Press.gif"],
  ["Pec Deck Fly", "Borst", "Machine", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Pec-Deck-Fly.gif"],
  ["Chest Press Machine", "Borst", "Machine", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Chest-Press-Machine.gif"],
  ["Push-up", "Borst", "Bodyweight", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Push-Up.gif"],
  ["Cable Crossover", "Borst", "Cable", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Cable-Crossover.gif"],
  ["High Cable Crossover", "Borst", "Cable", "https://fitnessprogramer.com/wp-content/uploads/2021/02/High-Cable-Crossover.gif"],
  ["Incline Cable Fly", "Borst", "Cable", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Incline-Cable-Fly.gif"],
  ["Lat Pulldown", "Rug", "Cable", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Lat-Pulldown.gif"],
  ["Pull-up", "Rug", "Bodyweight", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Pull-up.gif"],
  ["Seated Cable Row", "Rug", "Cable", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Seated-Cable-Row.gif"],
  ["Barbell Bent Over Row", "Rug", "Barbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Barbell-Bent-Over-Row.gif"],
  ["Dumbbell Row", "Rug", "Dumbbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Dumbbell-Row.gif"],
  ["T-Bar Row", "Rug", "Machine", "https://fitnessprogramer.com/wp-content/uploads/2021/06/T-Bar-Row.gif"],
  ["Face Pull", "Rug", "Cable", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Face-Pull.gif"],
  ["Dumbbell Shoulder Press", "Schouders", "Dumbbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Dumbbell-Shoulder-Press.gif"],
  ["Dumbbell Lateral Raise", "Schouders", "Dumbbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Dumbbell-Lateral-Raise.gif"],
  ["Cable Lateral Raise", "Schouders", "Cable", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Cable-Lateral-Raise.gif"],
  ["Rear Delt Machine Fly", "Schouders", "Machine", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Rear-Delt-Machine-Flys.gif"],
  ["Arnold Press", "Schouders", "Dumbbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Arnold-Press.gif"],
  ["Dumbbell Front Raise", "Schouders", "Dumbbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Dumbbell-Front-Raise.gif"],
  ["Dumbbell Shrug", "Schouders", "Dumbbell", "https://fitnessprogramer.com/wp-content/uploads/2021/04/Dumbbell-Shrug.gif"],
  ["Barbell Curl", "Biceps", "Barbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Barbell-Curl.gif"],
  ["Dumbbell Curl", "Biceps", "Dumbbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Dumbbell-Curl.gif"],
  ["Hammer Curl", "Biceps", "Dumbbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Hammer-Curl.gif"],
  ["Rope Pushdown", "Triceps", "Cable", "https://fitnessprogramer.com/wp-content/uploads/2021/06/Rope-Pushdown.gif"],
  ["Cable Rope Overhead Triceps Extension", "Triceps", "Cable", "https://fitnessprogramer.com/wp-content/uploads/2021/04/Cable-Rope-Overhead-Triceps-Extension.gif"],
  ["Close Grip Bench Press", "Triceps", "Barbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Close-Grip-Bench-Press.gif"],
  ["Triceps Dips", "Triceps", "Bodyweight", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Triceps-Dips.gif"],
  ["Bodyweight Squat", "Benen", "Bodyweight", "https://fitnessprogramer.com/wp-content/uploads/2021/05/Bodyweight-Squat.gif"],
  ["Lever Horizontal Leg Press", "Benen", "Machine", "https://fitnessprogramer.com/wp-content/uploads/2021/08/Lever-Horizontal-Leg-Press.gif"],
  ["Seated Leg Curl", "Benen", "Machine", "https://fitnessprogramer.com/wp-content/uploads/2021/08/Seated-Leg-Curl.gif"],
  ["Barbell Romanian Deadlift", "Benen", "Barbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Barbell-Romanian-Deadlift.gif"],
  ["Dumbbell Romanian Deadlift", "Benen", "Dumbbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Dumbbell-Romanian-Deadlift.gif"],
  ["Dumbbell Lunge", "Benen", "Dumbbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Dumbbell-Lunge.gif"],
  ["Dumbbell Bulgarian Split Squat", "Benen", "Dumbbell", "https://fitnessprogramer.com/wp-content/uploads/2021/05/Dumbbell-Bulgarian-Split-Squat.gif"],
  ["Standing Calf Raise", "Benen", "Machine", "https://fitnessprogramer.com/wp-content/uploads/2021/06/Standing-Calf-Raise.gif"],
  ["Barbell Hip Thrust", "Billen", "Barbell", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Barbell-Hip-Thrust.gif"],
  ["Barbell Glute Bridge", "Billen", "Barbell", "https://fitnessprogramer.com/wp-content/uploads/2021/12/Barbell-Glute-Bridge.gif"],
  ["Weighted Front Plank", "Buikspieren", "Bodyweight", "https://fitnessprogramer.com/wp-content/uploads/2021/04/Weighted-Front-Plank.gif"],
  ["Kneeling Cable Crunch", "Buikspieren", "Cable", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Kneeling-Cable-Crunch.gif"],
  ["Russian Twist", "Buikspieren", "Bodyweight", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Russian-Twist.gif"],
  ["Bicycle Crunch", "Buikspieren", "Bodyweight", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Bicycle-Crunch.gif"],
  ["Cross Crunch", "Buikspieren", "Bodyweight", "https://fitnessprogramer.com/wp-content/uploads/2022/07/Cross-Crunch.gif"],
  ["Lying Leg Raise", "Buikspieren", "Bodyweight", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Lying-Leg-Raise.gif"],
  ["Ab Wheel Rollout", "Buikspieren", "Ab wheel", "https://fitnessprogramer.com/wp-content/uploads/2021/06/Ab-Wheel-Rollout.gif"],
  ["Dead Bug", "Buikspieren", "Bodyweight", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Dead-Bug.gif"],
  ["Flutter Kicks", "Buikspieren", "Bodyweight", "https://fitnessprogramer.com/wp-content/uploads/2021/02/Flutter-Kicks.gif"],
  ["Medicine Ball Crunch", "Buikspieren", "Medicine ball", "https://fitnessprogramer.com/wp-content/uploads/2022/07/Medicine-Ball-Crunch.gif"],
  ["Stability Ball Knee Tuck", "Buikspieren", "Stability ball", "https://fitnessprogramer.com/wp-content/uploads/2021/06/Stability-Ball-Knee-Tuck.gif"],
  ["Loopband", "Cardio", "Cardio apparaat", "cardio:treadmill"],
  ["Hardlopen", "Cardio", "Cardio apparaat", "cardio:treadmill"],
  ["Incline lopen op loopband", "Cardio", "Cardio apparaat", "cardio:treadmill"],
  ["Stationary Bike", "Cardio", "Cardio apparaat", "cardio:bike"],
  ["StairMaster", "Cardio", "Cardio apparaat", "cardio:stair"],
  ["Crosstrainer", "Cardio", "Cardio apparaat", "https://fitnessprogramer.com/wp-content/uploads/2021/10/Elliptical-Machine.gif"],
  ["Rowing Machine", "Cardio", "Cardio apparaat", "https://fitnessprogramer.com/wp-content/uploads/2021/06/Rowing-Machine.gif"],
  ["Kettlebell Swing", "Billen", "Kettlebell", "https://fitnessprogramer.com/wp-content/uploads/2021/09/Kettlebell-Swings.gif"],
  ["Turkish Get Up", "Full body", "Kettlebell", "https://fitnessprogramer.com/wp-content/uploads/2021/08/Turkish-Get-Up.gif"],
  ["Kettlebell Windmill", "Buikspieren", "Kettlebell", "https://fitnessprogramer.com/wp-content/uploads/2021/09/Kettlebell-Windmill.gif"],
  ["Kettlebell Figure 8", "Full body", "Kettlebell", "https://fitnessprogramer.com/wp-content/uploads/2022/09/Kettlebell-Figure-8.gif"],
  ["Kettlebell Clean and Press", "Full body", "Kettlebell", "https://fitnessprogramer.com/wp-content/uploads/2023/06/Kettlebell-Clean-and-Press.gif"],
  ["Medicine Ball Overhead Throw", "Full body", "Medicine ball", "https://fitnessprogramer.com/wp-content/uploads/2023/09/Medicine-Ball-Overhead-Throw.gif"],
  ["Bosu Ball Push-Up", "Borst", "Bosu ball", "https://fitnessprogramer.com/wp-content/uploads/2022/07/Bosu-Ball-Push-Up.gif"]
].map(([name, group, equipment, image], index) => ({
  id: `lib-${index}`,
  name,
  group,
  equipment,
  image
}));

const PRODUCTS = [
  { id: "havermout", name: "Havermout", kcal: 379, protein: 13.2, carbs: 67.7, fat: 6.5 },
  { id: "kipfilet", name: "Kipfilet", kcal: 110, protein: 23, carbs: 0, fat: 1.5 },
  { id: "rijst", name: "Rijst gekookt", kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 },
  { id: "aardappel", name: "Aardappel gekookt", kcal: 87, protein: 1.9, carbs: 20.1, fat: 0.1 },
  { id: "zoete-aardappel", name: "Zoete aardappel", kcal: 86, protein: 1.6, carbs: 20.1, fat: 0.1 },
  { id: "volkoren-wrap", name: "Volkoren wrap", kcal: 310, protein: 9, carbs: 50, fat: 7 },
  { id: "broccoli", name: "Broccoli", kcal: 35, protein: 2.4, carbs: 7.2, fat: 0.4 },
  { id: "groentenmix", name: "Groentenmix", kcal: 42, protein: 2, carbs: 6, fat: 0.5 },
  { id: "zalm", name: "Zalm", kcal: 208, protein: 20, carbs: 0, fat: 13 },
  { id: "mager-gehakt", name: "Mager gehakt", kcal: 170, protein: 22, carbs: 3, fat: 8 },
  { id: "skyr", name: "Skyr", kcal: 63, protein: 11, carbs: 4, fat: 0.2 },
  { id: "kwark", name: "Magere kwark", kcal: 60, protein: 10, carbs: 4, fat: 0.2 },
  { id: "griekse-yoghurt", name: "Griekse yoghurt 0%", kcal: 59, protein: 10, carbs: 3.6, fat: 0.4 },
  { id: "huttenkase", name: "Huttenkase", kcal: 98, protein: 11, carbs: 3.4, fat: 4.3 },
  { id: "whey", name: "Whey protein", kcal: 390, protein: 80, carbs: 7, fat: 6 },
  { id: "ei", name: "Ei", kcal: 143, protein: 13, carbs: 1.1, fat: 9.5 },
  { id: "amandelen", name: "Amandelen", kcal: 579, protein: 21, carbs: 22, fat: 50 },
  { id: "banaan", name: "Banaan", kcal: 89, protein: 1.1, carbs: 23, fat: 0.3 },
  { id: "blauwe-bessen", name: "Blauwe bessen", kcal: 57, protein: 0.7, carbs: 14.5, fat: 0.3 },
  { id: "appel", name: "Appel", kcal: 52, protein: 0.3, carbs: 14, fat: 0.2 },
  { id: "volkoren-brood", name: "Volkoren brood", kcal: 247, protein: 9, carbs: 41, fat: 4.2 },
  { id: "volkoren-pasta", name: "Volkoren pasta gekookt", kcal: 124, protein: 5.3, carbs: 26, fat: 0.5 },
  { id: "quinoa", name: "Quinoa gekookt", kcal: 120, protein: 4.4, carbs: 21.3, fat: 1.9 },
  { id: "couscous", name: "Couscous gekookt", kcal: 112, protein: 3.8, carbs: 23.2, fat: 0.2 },
  { id: "bulgur", name: "Bulgur gekookt", kcal: 83, protein: 3.1, carbs: 18.6, fat: 0.2 },
  { id: "tonijn", name: "Tonijn in water", kcal: 116, protein: 26, carbs: 0, fat: 1 },
  { id: "kalkoenfilet", name: "Kalkoenfilet", kcal: 104, protein: 23, carbs: 0, fat: 1 },
  { id: "garnalen", name: "Garnalen", kcal: 99, protein: 24, carbs: 0.2, fat: 0.3 },
  { id: "rundertartaar", name: "Rundertartaar", kcal: 160, protein: 21, carbs: 0, fat: 8 },
  { id: "tofu", name: "Tofu", kcal: 144, protein: 15.7, carbs: 3.9, fat: 8.7 },
  { id: "linzen", name: "Linzen gekookt", kcal: 116, protein: 9, carbs: 20, fat: 0.4 },
  { id: "kikkererwten", name: "Kikkererwten gekookt", kcal: 164, protein: 8.9, carbs: 27.4, fat: 2.6 },
  { id: "pindakaas", name: "Pindakaas", kcal: 588, protein: 25, carbs: 20, fat: 50 },
  { id: "avocado", name: "Avocado", kcal: 160, protein: 2, carbs: 8.5, fat: 14.7 },
  { id: "hummus", name: "Hummus", kcal: 166, protein: 7.9, carbs: 14.3, fat: 9.6 },
  { id: "rijstwafel", name: "Rijstwafel", kcal: 387, protein: 8, carbs: 82, fat: 3 },
  { id: "muesli", name: "Muesli", kcal: 360, protein: 10, carbs: 62, fat: 7 },
  { id: "honing", name: "Honing", kcal: 304, protein: 0.3, carbs: 82, fat: 0 },
  { id: "courgette-paprika", name: "Courgette paprika mix", kcal: 28, protein: 1.2, carbs: 5, fat: 0.3 },
  { id: "tomaat-komkommer", name: "Tomaat komkommer mix", kcal: 20, protein: 0.9, carbs: 3.5, fat: 0.2 },
  { id: "olijfolie", name: "Olijfolie", kcal: 884, protein: 0, carbs: 0, fat: 100 }
];

const MEAL_LABELS = {
  breakfast: "Ontbijt",
  snack: "Tussendoor",
  lunch: "Middageten",
  dinner: "Avondeten",
  late: "Late night snack"
};

const MEAL_SECTIONS = [
  ["breakfast", "Ontbijt"],
  ["snack", "Tussendoor"],
  ["lunch", "Middageten"],
  ["dinner", "Avondeten"],
  ["late", "Late night snack"]
];

const RECIPE_TEMPLATES = {
  breakfast: [
    { name: "Skyr havermout bowl", style: "balanced", protein: "skyr", carb: "havermout", fat: "amandelen", volume: "blauwe-bessen", volumeGrams: 120 },
    { name: "Kwark banaan whey bowl", style: "high-carb", protein: "kwark", carb: "banaan", fat: "pindakaas", volume: "havermout", volumeGrams: 45 },
    { name: "Ei avocado ontbijt", style: "low-carb", protein: "ei", carb: "volkoren-brood", fat: "avocado", volume: "tomaat-komkommer", volumeGrams: 150 },
    { name: "Griekse yoghurt fruit bowl", style: "vegetarian", protein: "griekse-yoghurt", carb: "blauwe-bessen", fat: "amandelen", volume: "appel", volumeGrams: 120 },
    { name: "Huttenkase toast", style: "balanced", protein: "huttenkase", carb: "volkoren-brood", fat: "avocado", volume: "tomaat-komkommer", volumeGrams: 120 }
  ],
  lunch: [
    { name: "Kip rijst lunch bowl", style: "balanced", protein: "kipfilet", carb: "rijst", fat: "olijfolie", volume: "groentenmix", volumeGrams: 180 },
    { name: "Tonijn volkoren brood", style: "high-carb", protein: "tonijn", carb: "volkoren-brood", fat: "avocado", volume: "tomaat-komkommer", volumeGrams: 150 },
    { name: "Zalm broccoli lunch", style: "low-carb", protein: "zalm", carb: "broccoli", fat: "olijfolie", volume: "tomaat-komkommer", volumeGrams: 150 },
    { name: "Tofu wrap lunch", style: "vegetarian", protein: "tofu", carb: "volkoren-wrap", fat: "avocado", volume: "groentenmix", volumeGrams: 160 },
    { name: "Mager gehakt aardappel bowl", style: "balanced", protein: "mager-gehakt", carb: "aardappel", fat: "olijfolie", volume: "broccoli", volumeGrams: 170 }
  ],
  dinner: [
    { name: "Kip zoete aardappel bord", style: "balanced", protein: "kipfilet", carb: "zoete-aardappel", fat: "olijfolie", volume: "broccoli", volumeGrams: 200 },
    { name: "Pasta mager gehakt", style: "high-carb", protein: "mager-gehakt", carb: "volkoren-pasta", fat: "olijfolie", volume: "groentenmix", volumeGrams: 180 },
    { name: "Zalm groente bord", style: "low-carb", protein: "zalm", carb: "broccoli", fat: "avocado", volume: "tomaat-komkommer", volumeGrams: 160 },
    { name: "Tofu rijst wok", style: "vegetarian", protein: "tofu", carb: "rijst", fat: "olijfolie", volume: "groentenmix", volumeGrams: 200 },
    { name: "Tonijn pasta avond", style: "balanced", protein: "tonijn", carb: "volkoren-pasta", fat: "olijfolie", volume: "tomaat-komkommer", volumeGrams: 150 }
  ],
  snack: [
    { name: "Kwark fruit snack", style: "balanced", protein: "kwark", carb: "blauwe-bessen", fat: "amandelen", volume: "appel", volumeGrams: 100 },
    { name: "Whey banaan snack", style: "high-carb", protein: "whey", carb: "banaan", fat: "pindakaas", volume: "havermout", volumeGrams: 30 },
    { name: "Ei avocado snack", style: "low-carb", protein: "ei", carb: "tomaat-komkommer", fat: "avocado", volume: "huttenkase", volumeGrams: 80 },
    { name: "Skyr pindakaas bowl", style: "vegetarian", protein: "skyr", carb: "appel", fat: "pindakaas", volume: "blauwe-bessen", volumeGrams: 80 },
    { name: "Huttenkase bessen snack", style: "balanced", protein: "huttenkase", carb: "blauwe-bessen", fat: "amandelen", volume: "appel", volumeGrams: 90 }
  ]
};

RECIPE_TEMPLATES.breakfast.push(
  { name: "Protein muesli yoghurt", style: "balanced", protein: "griekse-yoghurt", carb: "muesli", fat: "amandelen", volume: "blauwe-bessen", volumeGrams: 120 },
  { name: "Whey havermout appel", style: "high-carb", protein: "whey", carb: "havermout", fat: "pindakaas", volume: "appel", volumeGrams: 140 },
  { name: "Hartige ei wrap", style: "balanced", protein: "ei", carb: "volkoren-wrap", fat: "avocado", volume: "tomaat-komkommer", volumeGrams: 140 },
  { name: "Skyr banaan honing", style: "high-carb", protein: "skyr", carb: "banaan", fat: "amandelen", volume: "honing", volumeGrams: 12 },
  { name: "Low-carb cottage ontbijt", style: "low-carb", protein: "huttenkase", carb: "blauwe-bessen", fat: "avocado", volume: "ei", volumeGrams: 80 },
  { name: "Vega tofu scramble toast", style: "vegetarian", protein: "tofu", carb: "volkoren-brood", fat: "olijfolie", volume: "courgette-paprika", volumeGrams: 150 }
);

RECIPE_TEMPLATES.lunch.push(
  { name: "Kalkoen avocado sandwich", style: "balanced", protein: "kalkoenfilet", carb: "volkoren-brood", fat: "avocado", volume: "tomaat-komkommer", volumeGrams: 160 },
  { name: "Garnalen couscous salade", style: "high-carb", protein: "garnalen", carb: "couscous", fat: "olijfolie", volume: "courgette-paprika", volumeGrams: 180 },
  { name: "Rundertartaar bulgur bowl", style: "balanced", protein: "rundertartaar", carb: "bulgur", fat: "olijfolie", volume: "groentenmix", volumeGrams: 180 },
  { name: "Linzen hummus wrap", style: "vegetarian", protein: "linzen", carb: "volkoren-wrap", fat: "hummus", volume: "tomaat-komkommer", volumeGrams: 150 },
  { name: "Tonijn quinoa bowl", style: "balanced", protein: "tonijn", carb: "quinoa", fat: "avocado", volume: "broccoli", volumeGrams: 170 },
  { name: "Kip low-carb salade", style: "low-carb", protein: "kipfilet", carb: "tomaat-komkommer", fat: "avocado", volume: "groentenmix", volumeGrams: 220 }
);

RECIPE_TEMPLATES.dinner.push(
  { name: "Kalkoen rijst groente", style: "balanced", protein: "kalkoenfilet", carb: "rijst", fat: "olijfolie", volume: "groentenmix", volumeGrams: 220 },
  { name: "Garnalen pasta bowl", style: "high-carb", protein: "garnalen", carb: "volkoren-pasta", fat: "olijfolie", volume: "courgette-paprika", volumeGrams: 190 },
  { name: "Rundertartaar aardappel bord", style: "balanced", protein: "rundertartaar", carb: "aardappel", fat: "olijfolie", volume: "broccoli", volumeGrams: 220 },
  { name: "Kikkererwten quinoa curry", style: "vegetarian", protein: "kikkererwten", carb: "quinoa", fat: "olijfolie", volume: "groentenmix", volumeGrams: 220 },
  { name: "Zalm avocado salade", style: "low-carb", protein: "zalm", carb: "tomaat-komkommer", fat: "avocado", volume: "broccoli", volumeGrams: 200 },
  { name: "Tofu bulgur groente", style: "vegetarian", protein: "tofu", carb: "bulgur", fat: "olijfolie", volume: "courgette-paprika", volumeGrams: 220 }
);

RECIPE_TEMPLATES.snack.push(
  { name: "Rijstwafel pindakaas whey", style: "balanced", protein: "whey", carb: "rijstwafel", fat: "pindakaas", volume: "banaan", volumeGrams: 80 },
  { name: "Skyr muesli snack", style: "high-carb", protein: "skyr", carb: "muesli", fat: "amandelen", volume: "blauwe-bessen", volumeGrams: 100 },
  { name: "Tonijn komkommer snack", style: "low-carb", protein: "tonijn", carb: "tomaat-komkommer", fat: "avocado", volume: "huttenkase", volumeGrams: 80 },
  { name: "Hummus groente rijstwafel", style: "vegetarian", protein: "hummus", carb: "rijstwafel", fat: "avocado", volume: "tomaat-komkommer", volumeGrams: 140 },
  { name: "Kwark honing appel", style: "high-carb", protein: "kwark", carb: "appel", fat: "amandelen", volume: "honing", volumeGrams: 10 },
  { name: "Ei huttenkase snackbox", style: "low-carb", protein: "ei", carb: "tomaat-komkommer", fat: "avocado", volume: "huttenkase", volumeGrams: 100 }
);

const DEFAULT_GOALS = {
  kcalTraining: 2600,
  kcalRest: 2300,
  protein: 160,
  carbsTraining: 300,
  carbsRest: 220,
  fat: 70,
  steps: 10000,
  sleep: 8,
  water: 3,
  wellbeing: 8,
  targetWeight: ""
};

const NAV = {
  trainer: [
    ["trainer-dashboard", "Dashboard"],
    ["agenda", "Agenda"],
    ["clients", "Leden"],
    ["training", "Schema builder"],
    ["training-log", "Trainingslog"],
    ["nutrition", "Voeding"],
    ["trackers", "Trackers"],
    ["administration", "Administratie"],
    ["finance", "Financien"],
    ["settings", "Instellingen"]
  ],
  client: [
    ["client-home", "Mijn dashboard"],
    ["training", "Training"],
    ["nutrition", "Voeding"],
    ["trackers", "Trackers"],
    ["agenda", "Agenda"]
  ]
};

const DEFAULT_RATE_ID = "rate-default";
const FINANCE_TABS = [
  ["overview", "Overzicht"],
  ["appointments", "Afspraken"],
  ["rates", "Tarieven"],
  ["clients", "Per client"]
];
const ADMIN_TYPES = {
  invoice: "Factuur",
  payment: "Betaling",
  expense: "Kosten / bon",
  note: "Notitie"
};
const CLIENT_PACKAGES = [
  { id: "", label: "Geen pakket gekozen", amount: "" },
  { id: "pt-basis", label: "1-op-1 PT Basis - 4x per maand", amount: 200 },
  { id: "pt-progressie", label: "1-op-1 PT Progressie - 8x per maand", amount: 400 },
  { id: "pt-transformatie", label: "1-op-1 PT Transformatie - 12x per maand", amount: 600 },
  { id: "duo-basis", label: "Duo Basis - 4x per maand", amount: 260 },
  { id: "duo-progressie", label: "Duo Progressie - 8x per maand", amount: 520 },
  { id: "duo-transformatie", label: "Duo Transformatie - 12x per maand", amount: 780 },
  { id: "online-coaching", label: "Online Coaching", amount: 200 },
  { id: "custom", label: "Anders / handmatig", amount: "" }
];
const DEFAULT_APPOINTMENT_TYPES = [
  { id: "appt-intake", name: "Intake", duration: 45, price: 0, color: "#2563eb", category: "Kennismaking", location: "Hoogerheide", capacity: 1 },
  { id: "appt-pt", name: "Personal training", duration: 60, price: 60, color: "#c89312", category: "Training", location: "Hoogerheide", capacity: 1 },
  { id: "appt-checkin", name: "Check-in", duration: 30, price: 0, color: "#16a34a", category: "Begeleiding", location: "Online", capacity: 1 },
  { id: "appt-measurement", name: "Meting", duration: 30, price: 0, color: "#0ea5e9", category: "Voortgang", location: "Hoogerheide", capacity: 1 },
  { id: "appt-nutrition", name: "Voedingscheck", duration: 30, price: 0, color: "#db2777", category: "Voeding", location: "Online", capacity: 1 },
  { id: "appt-online", name: "Online coaching", duration: 30, price: 0, color: "#7c3aed", category: "Online", location: "Online", capacity: 1 },
  { id: "appt-evaluation", name: "Evaluatiegesprek", duration: 45, price: 0, color: "#475569", category: "Evaluatie", location: "Hoogerheide", capacity: 1 }
];
let state = normalizeState(loadState());
let currentView = state.ui.role === "client" ? "client-home" : "trainer-dashboard";
let recipeOptions = [];

function seedState() {
  return {
    ui: {
      loggedIn: false,
      authEmail: "",
      authName: "",
      role: "trainer",
      theme: "dark",
      selectedClientId: "c1",
      calendarWeekStart: startOfWeekISO(),
      trackingWeekStart: startOfWeekISO(),
      trackerDayIndex: todayIndex()
    },
    trainerAccount: null,
    trainerCalc: [],
    trainerFinance: {
      rates: [
        { id: DEFAULT_RATE_ID, name: "Standaard sessie", amount: 60 }
      ],
      adminItems: []
    },
    clients: [
      {
        id: "c1",
        name: "Edwin Olivier",
        email: "edwin@example.nl",
        password: "client123",
        registered: true,
        goal: "Droger worden en conditie verbeteren",
        startDate: "2026-06-10",
        goals: {
          kcalTraining: 3023,
          kcalRest: 2723,
          protein: 160,
          carbsTraining: 452,
          carbsRest: 377,
          fat: 64,
          steps: 12000,
          sleep: 8,
          water: 3,
          wellbeing: 8,
          targetWeight: 90
        },
        planSummary: "4 krachttrainingen per week, gecontroleerde calorie-inname, dagelijks stappen halen en herstel monitoren.",
        trainingPlan: [
          { day: "Maandag", exercise: "Squat", sets: 4, reps: "6-8", tempo: "3-1-1", rest: "120s" },
          { day: "Maandag", exercise: "Bench press", sets: 4, reps: "6-8", tempo: "2-1-1", rest: "120s" },
          { day: "Donderdag", exercise: "Deadlift", sets: 3, reps: "5", tempo: "2-1-1", rest: "150s" }
        ],
        trainingAttendanceByWeek: {},
        nutritionPlan: [
          { meal: "Ontbijt", items: "Havermout 80g, whey 30g, banaan 120g", kcal: 527, protein: 36, carbs: 84, fat: 8 },
          { meal: "Lunch", items: "Kipfilet 200g, rijst 180g, groenten", kcal: 520, protein: 52, carbs: 55, fat: 5 }
        ],
        foodLog: [],
        steps: DAYS.map((day, index) => ({ day, value: index < 3 ? 10500 + index * 750 : "" })),
        dailyWeight: DAYS.map((day) => ({ day, value: "" })),
        dailyWeightByWeek: {},
        measurements: [
          { week: "Week 1", weight: 94.2, waist: 98, chest: 108, arm: 38, leg: 61 }
        ],
        wellbeing: DAYS.map((day, index) => ({
          day,
          energy: index < 3 ? 7 + index : "",
          stress: index < 3 ? 4 : "",
          motivation: index < 3 ? 8 : "",
          mood: index < 3 ? "Goed" : ""
        })),
        sleep: DAYS.map((day, index) => ({
          day,
          hours: index < 3 ? 7.2 + index * 0.2 : "",
          quality: index < 3 ? 8 : "",
          bed: "",
          wake: ""
        })),
        water: 1.5,
        appointments: [
          { id: "a1", day: "Vrijdag", date: "2026-06-12", time: "10:30", type: "Check-in" }
        ]
      },
      {
        id: "c2",
        name: "Sara Janssen",
        email: "sara@example.nl",
        password: "client123",
        registered: true,
        goal: "Spiermassa opbouwen",
        startDate: "2026-06-10",
        goals: {
          kcalTraining: 2450,
          kcalRest: 2200,
          protein: 135,
          carbsTraining: 280,
          carbsRest: 210,
          fat: 70,
          steps: 9000,
          sleep: 8,
          water: 2.5,
          wellbeing: 8,
          targetWeight: ""
        },
        planSummary: "3 full body trainingen per week, progressief verhogen en slaap consistent houden.",
        trainingPlan: [],
        trainingAttendanceByWeek: {},
        nutritionPlan: [],
        foodLog: [],
        steps: DAYS.map((day) => ({ day, value: "" })),
        dailyWeight: DAYS.map((day) => ({ day, value: "" })),
        dailyWeightByWeek: {},
        measurements: [],
        wellbeing: DAYS.map((day) => ({ day, energy: "", stress: "", motivation: "", mood: "" })),
        sleep: DAYS.map((day) => ({ day, hours: "", quality: "", bed: "", wake: "" })),
        water: 0,
        appointments: []
      }
    ]
  };
}

function defaultClientProfileData() {
  return {
    firstName: "",
    lastName: "",
    phone: "",
    birthDate: "",
    age: "",
    height: "",
    currentWeight: "",
    address: "",
    postalCode: "",
    city: "",
    country: "Nederland",
    emergencyName: "",
    emergencyPhone: "",
    injuries: "",
    package: ""
  };
}

function normalizeState(raw) {
  const next = raw && typeof raw === "object" ? raw : seedState();
  next.ui = { loggedIn: false, authEmail: "", authName: "", role: "trainer", theme: "dark", selectedClientId: "c1", calendarWeekStart: startOfWeekISO(), trackingWeekStart: startOfWeekISO(), trackerDayIndex: todayIndex(), trainingDay: "Maandag", openNutritionMeal: "breakfast", exerciseSearch: "", exerciseFilter: "Alles", financeTab: "overview", financeMonth: todayISO().slice(0, 7), financeClientId: "", ...(next.ui || {}) };
  next.ui.calendarWeekStart = startOfWeekISO(next.ui.calendarWeekStart || todayISO());
  next.ui.trackingWeekStart = startOfWeekISO(next.ui.trackingWeekStart || todayISO());
  next.ui.theme = next.ui.theme === "light" ? "light" : "dark";
  next.ui.trackerDayIndex = Math.max(0, Math.min(6, number(next.ui.trackerDayIndex, todayIndex())));
  if (!DAYS.includes(next.ui.trainingDay)) next.ui.trainingDay = "Maandag";
  if (!FINANCE_TABS.some(([id]) => id === next.ui.financeTab)) next.ui.financeTab = "overview";
  next.ui.financeMonth = /^\d{4}-\d{2}$/.test(next.ui.financeMonth || "") ? next.ui.financeMonth : todayISO().slice(0, 7);
  next.ui.financeClientId = String(next.ui.financeClientId || "");
  const currentTrackingWeek = next.ui.trackingWeekStart;
  next.trainerAccount = next.trainerAccount && typeof next.trainerAccount === "object" ? {
    name: next.trainerAccount.name || "Trainer",
    email: String(next.trainerAccount.email || "").trim().toLowerCase(),
    password: String(next.trainerAccount.password || "")
  } : null;
  next.trainerCalc = Array.isArray(next.trainerCalc) ? next.trainerCalc : [];
  next.exerciseLibrary = Array.isArray(next.exerciseLibrary) ? next.exerciseLibrary : [];
  next.exerciseLibrary.forEach((exercise, index) => {
    exercise.id ||= `custom-ex-${Date.now()}-${index}`;
    exercise.name ||= "Eigen oefening";
    exercise.group ||= "Overig";
    exercise.equipment ||= "Eigen";
    exercise.image ||= EXERCISE_IMAGE_FALLBACK;
  });
  const exerciseLookup = [...next.exerciseLibrary, ...DEFAULT_EXERCISE_LIBRARY];
  next.trainerFinance = next.trainerFinance && typeof next.trainerFinance === "object" ? next.trainerFinance : {};
  next.trainerFinance.invoiceSettings = {
    businessName: "Fit Met Zorge",
    ownerName: next.trainerAccount?.name || "Youri Zorge",
    logoUrl: FMZ_INVOICE_LOGO_URL,
    email: next.trainerAccount?.email || "",
    phone: "0630422117",
    address: "",
    postalCity: "Hoogerheide",
    country: "Nederland",
    vatNumber: "",
    chamberNumber: "",
    iban: "",
    paymentTermDays: 14,
    vatPercent: 21,
    note: "Bedankt voor je vertrouwen in Fit Met Zorge.",
    ...(next.trainerFinance.invoiceSettings || {})
  };
  next.trainerFinance.invoiceSettings.paymentTermDays = number(next.trainerFinance.invoiceSettings.paymentTermDays, 14);
  next.trainerFinance.invoiceSettings.vatPercent = number(next.trainerFinance.invoiceSettings.vatPercent, 21);
  if (!next.trainerFinance.invoiceSettings.logoUrl || String(next.trainerFinance.invoiceSettings.logoUrl).includes("assets/fit-met-zorge-logo-cropped.png")) {
    next.trainerFinance.invoiceSettings.logoUrl = FMZ_INVOICE_LOGO_URL;
  }
  next.trainerFinance.rates = Array.isArray(next.trainerFinance.rates) ? next.trainerFinance.rates : [];
  next.trainerFinance.adminItems = Array.isArray(next.trainerFinance.adminItems) ? next.trainerFinance.adminItems : [];
  next.trainerFinance.appointmentTypes = Array.isArray(next.trainerFinance.appointmentTypes) ? next.trainerFinance.appointmentTypes : DEFAULT_APPOINTMENT_TYPES.map((entry) => ({ ...entry }));
  next.trainerFinance.invoiceSequenceNext = Math.max(number(next.trainerFinance.invoiceSequenceNext, 1) || 1, 1);
  if (!next.trainerFinance.rates.length) {
    next.trainerFinance.rates.push({ id: DEFAULT_RATE_ID, name: "Standaard sessie", amount: 60 });
  }
  if (!next.trainerFinance.appointmentTypes.length) {
    next.trainerFinance.appointmentTypes = DEFAULT_APPOINTMENT_TYPES.map((entry) => ({ ...entry }));
  }
  next.trainerFinance.appointmentTypes.forEach((type, index) => {
    type.id ||= `appt-type-${Date.now()}-${index}`;
    type.name ||= "Afspraaksoort";
    type.duration = type.duration === "" || type.duration === undefined ? "" : number(type.duration, 0);
    type.price = type.price === "" || type.price === undefined ? "" : number(type.price, 0);
    type.color ||= "#c89312";
    type.category ||= "";
    type.location ||= "";
    type.capacity = type.capacity === "" || type.capacity === undefined ? "" : number(type.capacity, 0);
  });
  next.trainerFinance.rates.forEach((rate, index) => {
    rate.id ||= `rate-${Date.now()}-${index}`;
    rate.name ||= "Tarief";
    rate.amount = number(rate.amount, 0);
  });
  next.trainerFinance.adminItems.forEach((item, index) => {
    item.id ||= `admin-${Date.now()}-${index}`;
    item.type = ADMIN_TYPES[item.type] ? item.type : "invoice";
    item.clientId ||= "";
    item.appointmentId ||= "";
    item.description ||= "Administratie item";
    item.date ||= todayISO();
    item.dueDate ||= "";
    item.amount = item.amount === "" || item.amount === undefined ? "" : number(item.amount, 0);
    item.status = item.status === "paid" ? "paid" : "unpaid";
    if (item.type === "invoice") item.invoiceNo ||= "";
  });
  const highestExistingInvoice = highestInvoiceNumberSequence(next.trainerFinance.adminItems.map((item) => item.invoiceNo).filter(Boolean));
  next.trainerFinance.invoiceSequenceNext = Math.max(next.trainerFinance.invoiceSequenceNext, highestExistingInvoice + 1);
  next.trainerFinance.adminItems.forEach((item) => {
    if (item.type === "invoice" && !item.invoiceNo) {
      item.invoiceNo = nextInvoiceNumber(next.trainerFinance);
    }
  });
  next.clients = Array.isArray(next.clients) ? next.clients : seedState().clients;
  next.clients.forEach((item) => {
    item.email = String(item.email || "").trim().toLowerCase();
    item.password ||= "client123";
    item.registered = item.registered ?? true;
    item.profile = { ...defaultClientProfileData(), ...(item.profile || {}) };
    if (!item.profile.firstName && item.name) item.profile.firstName = String(item.name).split(" ")[0] || "";
    if (!item.profile.lastName && item.name) item.profile.lastName = String(item.name).split(" ").slice(1).join(" ");
    item.startDate ||= todayISO();
    item.profile.package ||= item.package || "";
    const normalizedPackage = packageByValue(item.profile.package);
    if (normalizedPackage?.id) item.profile.package = normalizedPackage.id;
    item.goals = { ...DEFAULT_GOALS, ...(item.goals || {}) };
    item.planSummary ||= "Plan nog invullen.";
    item.coachNotesByWeek = item.coachNotesByWeek && typeof item.coachNotesByWeek === "object" ? item.coachNotesByWeek : {};
    item.trainingPlan = Array.isArray(item.trainingPlan) ? item.trainingPlan : [];
    item.trainingPlan.forEach((exercise, exerciseIndex) => {
      const libraryMatch = exerciseLookup.find((entry) => entry.name.toLowerCase() === String(exercise.exercise || "").trim().toLowerCase());
      exercise.id ||= `training-${Date.now()}-${exerciseIndex}-${Math.random().toString(16).slice(2)}`;
      exercise.day ||= "Maandag";
      exercise.exercise ||= libraryMatch?.name || "Oefening";
      exercise.group ||= libraryMatch?.group || "";
      exercise.equipment ||= libraryMatch?.equipment || "";
      exercise.image ||= libraryMatch?.image || "";
      exercise.schemaName ||= "Trainingsschema";
      exercise.published ??= true;
      exercise.targetWeight ??= exercise.weight ?? "";
      exercise.actualSets ??= "";
      exercise.actualReps ??= "";
      exercise.actualWeight ??= "";
      exercise.notes ??= "";
      exercise.logsByWeek = exercise.logsByWeek && typeof exercise.logsByWeek === "object" ? exercise.logsByWeek : {};
      if (!exercise.logsByWeek[currentTrackingWeek]) {
        exercise.logsByWeek[currentTrackingWeek] = {
          actualSets: exercise.actualSets || "",
          actualReps: exercise.actualReps || "",
          actualWeight: exercise.actualWeight || "",
          notes: exercise.notes || ""
        };
      }
      Object.keys(exercise.logsByWeek).forEach((week) => {
        exercise.logsByWeek[week].actualSets ??= "";
        exercise.logsByWeek[week].actualReps ??= "";
        exercise.logsByWeek[week].actualWeight ??= "";
        exercise.logsByWeek[week].notes ??= "";
      });
    });
    item.trainingAttendanceByWeek = normalizeWeekStore(
      item.trainingAttendanceByWeek,
      currentTrackingWeek,
      item.trainingAttendance,
      "status"
    );
    item.nutritionPlan = Array.isArray(item.nutritionPlan) ? item.nutritionPlan : [];
    item.nutritionPlan.forEach((meal, mealIndex) => {
      meal.id ||= `meal-${Date.now()}-${mealIndex}-${Math.random().toString(16).slice(2)}`;
      meal.mealType = normalizeMealType(meal.mealType || meal.type || meal.meal);
      meal.schemaName ||= "Voedingsschema";
      meal.published ??= true;
      meal.status ||= "";
      meal.alternative ||= "";
      meal.logsByWeek = meal.logsByWeek && typeof meal.logsByWeek === "object" ? meal.logsByWeek : {};
      if (!meal.logsByWeek[currentTrackingWeek]) {
        meal.logsByWeek[currentTrackingWeek] = {
          status: meal.status || "",
          alternative: meal.alternative || ""
        };
      }
    });
    item.foodLog = Array.isArray(item.foodLog) ? item.foodLog : [];
    item.foodLog.forEach((entry) => {
      entry.id ||= `food-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      entry.date ||= todayISO();
      entry.mealType = entry.mealType ? normalizeMealType(entry.mealType) : "";
      entry.status ||= "";
      entry.planMealId ||= "";
      entry.unit ||= "g";
      entry.amount ??= entry.grams ?? "";
      entry.note ||= "";
    });
    item.steps = normalizeWeek(item.steps, "value");
    item.stepsByWeek = normalizeWeekStore(item.stepsByWeek, currentTrackingWeek, item.steps, "value");
    item.dailyWeight = normalizeWeek(item.dailyWeight, "value", { waist: "", chest: "", armLeft: "", armRight: "", legLeft: "", legRight: "", note: "", photoFront: "", photoSide: "", photoBack: "", photoExtra: "" });
    item.dailyWeightByWeek = normalizeWeekStore(item.dailyWeightByWeek, currentTrackingWeek, item.dailyWeight, "value", { waist: "", chest: "", armLeft: "", armRight: "", legLeft: "", legRight: "", note: "", photoFront: "", photoSide: "", photoBack: "", photoExtra: "" });
    item.wellbeing = normalizeWeek(item.wellbeing, "energy", { stress: "", motivation: "", mood: "" });
    item.wellbeingByWeek = normalizeWeekStore(item.wellbeingByWeek, currentTrackingWeek, item.wellbeing, "energy", { stress: "", motivation: "", mood: "" });
    item.sleep = normalizeWeek(item.sleep, "hours", { quality: "", bed: "", wake: "" });
    item.sleepByWeek = normalizeWeekStore(item.sleepByWeek, currentTrackingWeek, item.sleep, "hours", { quality: "", bed: "", wake: "" });
    item.measurements = Array.isArray(item.measurements) ? item.measurements : [];
    item.water = number(item.water, 0);
    item.waterByWeek = item.waterByWeek && typeof item.waterByWeek === "object" ? item.waterByWeek : {};
    item.waterByWeek[currentTrackingWeek] ??= item.water;
    Object.keys(item.waterByWeek).forEach((week) => {
      item.waterByWeek[week] = normalizeWaterWeek(item.waterByWeek[week]);
    });
    item.appointments = Array.isArray(item.appointments) ? item.appointments : [];
    item.appointments.forEach((appt) => {
      if (!appt.date && appt.day) {
        const match = weekDates(next.ui.calendarWeekStart).find((weekDay) => weekDay.day === appt.day);
        appt.date = match?.date || todayISO();
      }
      appt.day = dayNameFromDate(appt.date) || appt.day || "Maandag";
      appt.id ||= `a${Date.now()}${Math.random().toString(16).slice(2)}`;
      appt.appointmentTypeId ||= "";
      const apptType = next.trainerFinance.appointmentTypes.find((type) => type.id === appt.appointmentTypeId);
      appt.duration = appt.duration === "" || appt.duration === undefined ? (apptType?.duration ?? "") : number(appt.duration, 0);
      appt.color ||= apptType?.color || "#c89312";
      appt.location ||= apptType?.location || "";
      appt.repeat ||= "";
      appt.rateId ||= "";
      appt.rateName ||= "";
      appt.amount = appt.amount === "" || appt.amount === undefined ? "" : number(appt.amount, 0);
      appt.paymentStatus = appt.paymentStatus === "paid" || appt.paid === true ? "paid" : "unpaid";
      appt.adminItemId ||= "";
      appt.adminItemSuppressed = appt.adminItemSuppressed === true;
    });
  });
  if (!next.clients.some((item) => item.id === next.ui.selectedClientId)) {
    next.ui.selectedClientId = next.clients[0]?.id || "";
  }
  if (next.ui.financeClientId && !next.clients.some((item) => item.id === next.ui.financeClientId)) {
    next.ui.financeClientId = "";
  }
  if (next.ui.loggedIn && next.ui.role === "client") {
    const authClient = next.clients.find((item) => item.email === next.ui.authEmail);
    if (authClient) next.ui.selectedClientId = authClient.id;
    else {
      next.ui.loggedIn = false;
      next.ui.authEmail = "";
      next.ui.authName = "";
      next.ui.role = "trainer";
    }
  }
  if (next.ui.loggedIn && next.ui.role === "trainer" && !next.trainerAccount?.email) {
    next.ui.loggedIn = false;
    next.ui.authEmail = "";
    next.ui.authName = "";
    next.ui.role = "trainer";
  }
  return next;
}

function normalizeWeek(source, primaryKey, rest = {}) {
  const byDay = new Map((Array.isArray(source) ? source : []).map((item) => [item.day, item]));
  return DAYS.map((day) => ({ day, [primaryKey]: "", ...rest, ...(byDay.get(day) || {}) }));
}

function normalizeWeekStore(source, weekStart, fallback, primaryKey, rest = {}) {
  const store = source && typeof source === "object" && !Array.isArray(source) ? source : {};
  if (!store[weekStart]) store[weekStart] = fallback;
  Object.keys(store).forEach((week) => {
    store[week] = normalizeWeek(store[week], primaryKey, rest);
  });
  return store;
}

function dayNameFromDate(dateValue) {
  if (!dateValue) return "";
  const date = new Date(`${dateValue}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "";
  return DAYS[(date.getDay() + 6) % 7];
}

function todayISO() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function startOfWeekISO(dateValue = todayISO()) {
  const date = new Date(`${dateValue}T12:00:00`);
  const diff = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - diff);
  return date.toISOString().slice(0, 10);
}

function todayIndex(dateValue = todayISO()) {
  const date = new Date(`${dateValue}T12:00:00`);
  return (date.getDay() + 6) % 7;
}

function addDaysISO(dateValue, days) {
  const date = new Date(`${dateValue}T12:00:00`);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function formatShortDate(dateValue) {
  const date = new Date(`${dateValue}T12:00:00`);
  return date.toLocaleDateString("nl-NL", { day: "2-digit", month: "short" });
}

function formatLongDutchDate(dateValue) {
  if (!dateValue) return "-";
  const date = new Date(`${dateValue}T12:00:00`);
  if (Number.isNaN(date.getTime())) return dateValue;
  const label = date.toLocaleDateString("nl-NL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
  return `${label.charAt(0).toUpperCase()}${label.slice(1)}`;
}

function weekDates(weekStart) {
  return DAYS.map((day, index) => ({ day, date: addDaysISO(weekStart, index) }));
}

function activeWeekStart() {
  return state.ui.trackingWeekStart || startOfWeekISO();
}

function activeWeekEnd() {
  return addDaysISO(activeWeekStart(), 6);
}

function formatWeekRange(weekStart) {
  return `${formatShortDate(weekStart)} - ${formatShortDate(addDaysISO(weekStart, 6))}`;
}

function isDateInActiveWeek(dateValue) {
  if (!dateValue) return false;
  return dateValue >= activeWeekStart() && dateValue <= activeWeekEnd();
}

function weekArray(selected, storeKey, primaryKey, rest = {}) {
  selected[storeKey] = selected[storeKey] && typeof selected[storeKey] === "object" ? selected[storeKey] : {};
  selected[storeKey][activeWeekStart()] = normalizeWeek(selected[storeKey][activeWeekStart()], primaryKey, rest);
  return selected[storeKey][activeWeekStart()];
}

function hasSelectedClient(selected = client()) {
  return Boolean(selected?.id);
}

function emptyTrackerState(message = "Voeg eerst een client toe om deze tracker te gebruiken.") {
  return `<div class="empty-state">${message}</div>`;
}

function trainingAttendanceWeek(selected) {
  return weekArray(selected, "trainingAttendanceByWeek", "status");
}

function coachWeekNote(selected) {
  selected.coachNotesByWeek = selected.coachNotesByWeek && typeof selected.coachNotesByWeek === "object" ? selected.coachNotesByWeek : {};
  selected.coachNotesByWeek[activeWeekStart()] ||= { nextTraining: "" };
  selected.coachNotesByWeek[activeWeekStart()].nextTraining ??= "";
  return selected.coachNotesByWeek[activeWeekStart()];
}

function trainingAttendanceOptions(selectedValue) {
  return ["", "Geweest", "Niet geweest"]
    .map((value) => `<option value="${value}" ${value === selectedValue ? "selected" : ""}>${value || "Nog niet ingevuld"}</option>`)
    .join("");
}

function attendanceLabel(value) {
  return value || "Nog niet ingevuld";
}

function attendanceClass(value) {
  if (value === "Geweest") return "ok";
  if (value === "Niet geweest") return "bad";
  return "";
}

function normalizeWaterWeek(value) {
  if (Array.isArray(value)) return normalizeWeek(value, "value");
  const total = number(value);
  return DAYS.map((day, index) => ({ day, value: index === 0 && total ? total : "" }));
}

function weekWaterEntries(selected) {
  selected.waterByWeek = selected.waterByWeek && typeof selected.waterByWeek === "object" ? selected.waterByWeek : {};
  selected.waterByWeek[activeWeekStart()] = normalizeWaterWeek(selected.waterByWeek[activeWeekStart()] ?? "");
  return selected.waterByWeek[activeWeekStart()];
}

function weekWater(selected) {
  return weekWaterEntries(selected).reduce((sum, item) => sum + number(item.value), 0);
}

function setWaterDay(selected, index, value) {
  const entries = weekWaterEntries(selected);
  entries[Number(index)].value = value === "" ? "" : Math.max(0, number(value));
  selected.water = weekWater(selected);
}

function addWaterDay(selected, index, amount) {
  const entries = weekWaterEntries(selected);
  const nextValue = Math.max(0, number(entries[Number(index)].value) + number(amount));
  entries[Number(index)].value = Number(nextValue.toFixed(2));
  selected.water = weekWater(selected);
}

function exerciseWeekLog(exercise) {
  exercise.logsByWeek = exercise.logsByWeek && typeof exercise.logsByWeek === "object" ? exercise.logsByWeek : {};
  exercise.logsByWeek[activeWeekStart()] ||= { actualSets: "", actualReps: "", actualWeight: "", notes: "" };
  exercise.logsByWeek[activeWeekStart()].actualWeight ??= "";
  return exercise.logsByWeek[activeWeekStart()];
}

function mealWeekLog(meal) {
  meal.logsByWeek = meal.logsByWeek && typeof meal.logsByWeek === "object" ? meal.logsByWeek : {};
  meal.logsByWeek[activeWeekStart()] ||= { status: "", alternative: "" };
  return meal.logsByWeek[activeWeekStart()];
}

function setSaveFeedback(key, message, isError = false) {
  const target = document.querySelector(`[data-save-feedback="${key}"]`);
  if (!target) return;
  target.textContent = message;
  target.classList.toggle("error", isError);
  target.classList.toggle("ok", !isError && Boolean(message));
}

function collectTrackerDay(type, index) {
  const selected = client();
  if (!hasSelectedClient(selected)) return false;
  const dayIndex = Number(index);
  if (type === "steps") {
    const input = document.querySelector(`[data-step-index="${dayIndex}"]`);
    if (input) weekArray(selected, "stepsByWeek", "value")[dayIndex].value = input.value;
  }
  if (type === "sleep") {
    document.querySelectorAll(`[data-sleep-day="${dayIndex}"]`).forEach((input) => {
      const [, key] = input.dataset.sleep.split(":");
      weekArray(selected, "sleepByWeek", "hours", { quality: "", bed: "", wake: "" })[dayIndex][key] = input.value;
    });
  }
  if (type === "wellbeing") {
    document.querySelectorAll(`[data-wellbeing-day="${dayIndex}"]`).forEach((input) => {
      const [, key] = input.dataset.wellbeing.split(":");
      weekArray(selected, "wellbeingByWeek", "energy", { stress: "", motivation: "", mood: "" })[dayIndex][key] = input.value;
    });
  }
  if (type === "water") {
    const input = document.querySelector(`[data-water-day-input="${dayIndex}"]`);
    if (input) setWaterDay(selected, dayIndex, input.value);
  }
  if (type === "progress") {
    const weightEntries = weekArray(selected, "dailyWeightByWeek", "value", { waist: "", chest: "", armLeft: "", armRight: "", legLeft: "", legRight: "", note: "", photoFront: "", photoSide: "", photoBack: "", photoExtra: "" });
    const input = document.querySelector(`[data-weight-index="${dayIndex}"]`);
    if (input) weightEntries[dayIndex].value = input.value;
    document.querySelectorAll(`[data-progress-day="${dayIndex}"]`).forEach((field) => {
      const [, key] = field.dataset.progress.split(":");
      weightEntries[dayIndex][key] = field.value;
    });
    selected.dailyWeight = weightEntries;
  }
  if (type === "training") {
    const status = document.querySelector(`[data-training-attendance="${dayIndex}"]`);
    if (status) trainingAttendanceWeek(selected)[dayIndex].status = status.value;
    document.querySelectorAll(`[data-training-log-day="${dayIndex}"]`).forEach((input) => {
      const [exerciseIndex, key] = input.dataset.trainingLog.split(":");
      const exercise = selected.trainingPlan[Number(exerciseIndex)];
      if (exercise) exerciseWeekLog(exercise)[key] = input.value;
    });
  }
  return true;
}

function renderTrackerSection(type) {
  if (type === "training") renderTraining();
  if (type === "steps") renderSteps();
  if (type === "wellbeing") renderWellbeing();
  if (type === "sleep") renderSleep();
  if (type === "water") renderWater();
  if (type === "progress") renderProgress();
  if (type === "trackers") renderTrackersOverview();
  renderClientHome();
  renderTrainerDashboard();
}

async function saveTrackerDay(type, index) {
  const key = `${type}-${index}`;
  if (!collectTrackerDay(type, index)) {
    setSaveFeedback(key, "Geen client geselecteerd.", true);
    return;
  }

  saveState();
  try {
    if (isOnlineMode() && onlineProfile && !onlineReady) {
      throw new Error("Online verbinding is nog niet klaar.");
    }
    if (isOnlineMode() && onlineReady && onlineProfile) {
      window.clearTimeout(cloudSaveTimer);
      const result = await saveStateToCloud();
      if (!result?.ok) throw result?.error || new Error("Supabase opslaan mislukt.");
    }
    renderTrackerSection(type);
    setSaveFeedback(key, "Opgeslagen");
  } catch (error) {
    renderTrackerSection(type);
    setSaveFeedback(key, `Opslaan mislukt: ${error.message}`, true);
  }
}

async function persistActionFeedback(key, successMessage, render = renderAll) {
  saveState();
  try {
    if (isOnlineMode() && onlineProfile && !onlineReady) {
      throw new Error("Online verbinding is nog niet klaar.");
    }
    if (isOnlineMode() && onlineReady && onlineProfile) {
      window.clearTimeout(cloudSaveTimer);
      const result = await saveStateToCloud();
      if (!result?.ok) throw result?.error || new Error("Supabase opslaan mislukt.");
    }
    render();
    if (key) setSaveFeedback(key, successMessage);
    return true;
  } catch (error) {
    render();
    if (key) setSaveFeedback(key, `${successMessage} mislukt: ${error.message}`, true);
    return false;
  }
}

function productById(id) {
  return PRODUCTS.find((item) => item.id === id);
}

function amountToGrams(amount, unit) {
  const value = number(amount);
  if (unit === "l") return value * 1000;
  return value;
}

function foodEntryFromProduct(product, amount, unit, note = "") {
  const gramsForMacro = amountToGrams(amount, unit);
  return {
    name: product.name,
    amount: number(amount),
    unit,
    grams: gramsForMacro,
    kcal: gramsForMacro * product.kcal / 100,
    protein: gramsForMacro * product.protein / 100,
    carbs: gramsForMacro * product.carbs / 100,
    fat: gramsForMacro * product.fat / 100,
    note
  };
}

function roundRecipeGrams(grams, product) {
  const step = ["olijfolie", "pindakaas", "honing"].includes(product.id) ? 5 : 10;
  return Math.max(step, Math.round(number(grams) / step) * step);
}

function formatRecipeAmount(grams) {
  if (number(grams) >= 1000) return `${fmt(number(grams) / 1000, 1)} kg`;
  return `${fmt(grams)}g`;
}

function safeLocalGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeLocalSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The app can still run in memory if the browser blocks storage.
  }
}

function safeLocalRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage cleanup failures.
  }
}

function rememberLoginEnabled() {
  return safeLocalGet(REMEMBER_KEY) !== "false";
}

function setRememberPreference(remember, email = "", role = "trainer") {
  safeLocalSet(REMEMBER_KEY, remember ? "true" : "false");
  if (remember) {
    safeLocalSet(REMEMBER_DETAILS_KEY, JSON.stringify({ email, role }));
  } else {
    safeLocalRemove(REMEMBER_DETAILS_KEY);
  }
}

function localStateSnapshot() {
  const snapshot = JSON.parse(JSON.stringify(state));
  if (!rememberLoginEnabled()) {
    snapshot.ui.loggedIn = false;
    snapshot.ui.authEmail = "";
    snapshot.ui.authName = "";
    snapshot.ui.role = "trainer";
  }
  return snapshot;
}

function loadState() {
  try {
    const stored = localStorage.getItem(STORE_KEY);
    return stored ? JSON.parse(stored) : seedState();
  } catch {
    return seedState();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(localStateSnapshot()));
  } catch {
    // Safari or strict local-file settings can block localStorage. The app still works in memory.
  }
  scheduleCloudSave();
}

function $(selector) {
  return document.querySelector(selector);
}

function escapeHTML(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function cardioIllustration(type) {
  const machines = {
    treadmill: "<rect x='56' y='182' width='248' height='24' rx='10' fill='#edf2f6' stroke='#8896a3' stroke-width='5'/><path d='M90 182 L138 104 H252' fill='none' stroke='#8896a3' stroke-width='7' stroke-linecap='round'/><rect x='232' y='74' width='56' height='38' rx='9' fill='#ffffff' stroke='#8896a3' stroke-width='5'/><path d='M74 208 H314' stroke='#c9d2dc' stroke-width='5' stroke-linecap='round'/>",
    bike: "<circle cx='96' cy='178' r='38' fill='#ffffff' stroke='#8896a3' stroke-width='7'/><circle cx='238' cy='178' r='38' fill='#ffffff' stroke='#8896a3' stroke-width='7'/><path d='M96 178 L154 124 L238 178 M154 124 L180 178 M154 124 H214' fill='none' stroke='#8896a3' stroke-width='7' stroke-linecap='round'/><path d='M214 124 H252' stroke='#8896a3' stroke-width='7' stroke-linecap='round'/><circle cx='180' cy='178' r='7' fill='#c9d2dc'/>",
    stair: "<path d='M72 200 H288 V176 H232 V152 H176 V128 H120 V104 H72 Z' fill='#edf2f6' stroke='#8896a3' stroke-width='6' stroke-linejoin='round'/><path d='M92 88 H270 M100 88 L72 200 M262 88 L288 200' fill='none' stroke='#8896a3' stroke-width='7' stroke-linecap='round'/><path d='M120 128 H176 M176 152 H232 M232 176 H288' stroke='#c9d2dc' stroke-width='5' stroke-linecap='round'/>"
  };
  const bodyPose = type === "bike"
    ? "<circle cx='174' cy='70' r='15' fill='#515d6b'/><path d='M170 88 L146 126 L188 142 L214 122' fill='none' stroke='#515d6b' stroke-width='8' stroke-linecap='round' stroke-linejoin='round'/><path d='M188 142 L180 178 M188 142 L230 178' stroke='#515d6b' stroke-width='7' stroke-linecap='round'/><path d='M152 114 L120 178' stroke='#c74235' stroke-width='12' stroke-linecap='round' opacity='.9'/>"
    : "<circle cx='176' cy='58' r='15' fill='#515d6b'/><path d='M174 76 L154 126 L186 150 L216 118' fill='none' stroke='#515d6b' stroke-width='8' stroke-linecap='round' stroke-linejoin='round'/><path d='M186 150 L160 196 M186 150 L226 190' stroke='#515d6b' stroke-width='7' stroke-linecap='round'/><path d='M158 126 L188 150' stroke='#c74235' stroke-width='12' stroke-linecap='round' opacity='.9'/>";
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 260'><rect width='360' height='260' rx='24' fill='#ffffff'/><rect x='12' y='12' width='336' height='236' rx='18' fill='#fbfcfd' stroke='#dde3ea' stroke-width='4'/>${machines[type] || machines.treadmill}${bodyPose}<text x='26' y='36' font-family='Arial' font-size='18' font-weight='800' fill='#515d6b'>Fit Met Zorge</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function exerciseImageSrc(image) {
  if (String(image || "").startsWith("cardio:")) return cardioIllustration(String(image).split(":")[1]);
  return image || EXERCISE_IMAGE_FALLBACK;
}

function renderExerciseImage(item, className = "exercise-photo") {
  return `<div class="${className}"><img src="${escapeHTML(exerciseImageSrc(item?.image))}" alt="Foto van ${escapeHTML(item?.name || item?.exercise || "oefening")}" loading="lazy" onerror="this.src='${EXERCISE_IMAGE_FALLBACK}'" /></div>`;
}

function fullExerciseLibrary() {
  const custom = Array.isArray(state.exerciseLibrary) ? state.exerciseLibrary : [];
  return [...custom, ...DEFAULT_EXERCISE_LIBRARY];
}

function exerciseLibraryItemById(id) {
  return fullExerciseLibrary().find((item) => item.id === id);
}

function exerciseLibraryMatch(name) {
  const needle = String(name || "").trim().toLowerCase();
  return fullExerciseLibrary().find((item) => item.name.toLowerCase() === needle);
}

function emptyClient() {
  return {
    id: "",
    name: "Nog geen client",
    email: "",
    password: "",
    registered: false,
    profile: defaultClientProfileData(),
    goal: "",
    startDate: todayISO(),
    goals: { ...DEFAULT_GOALS },
    planSummary: "Voeg eerst een client toe.",
    trainingPlan: [],
    trainingAttendanceByWeek: {},
    nutritionPlan: [],
    foodLog: [],
    steps: DAYS.map((day) => ({ day, value: "" })),
    stepsByWeek: {},
    dailyWeight: DAYS.map((day) => ({ day, value: "" })),
    dailyWeightByWeek: {},
    measurements: [],
    wellbeing: DAYS.map((day) => ({ day, energy: "", stress: "", motivation: "", mood: "" })),
    wellbeingByWeek: {},
    sleep: DAYS.map((day) => ({ day, hours: "", quality: "", bed: "", wake: "" })),
    sleepByWeek: {},
    water: 0,
    waterByWeek: {},
    appointments: []
  };
}

function client() {
  if (state.ui.loggedIn && state.ui.role === "client") {
    return state.clients.find((item) => item.email === state.ui.authEmail) || emptyClient();
  }
  return state.clients.find((item) => item.id === state.ui.selectedClientId) || state.clients[0] || emptyClient();
}

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function fmt(value, digits = 0) {
  if (value === "" || value === null || value === undefined || Number.isNaN(Number(value))) return "-";
  return Number(value).toLocaleString("nl-NL", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

function average(values) {
  const nums = values.map(Number).filter((item) => Number.isFinite(item) && item > 0);
  if (!nums.length) return "";
  return nums.reduce((sum, item) => sum + item, 0) / nums.length;
}

function todayKcalGoal(selected) {
  const day = new Date().getDay();
  const isRest = day === 0 || day === 6;
  return isRest ? selected.goals.kcalRest : selected.goals.kcalTraining;
}

function sumFoodEntries(entries) {
  return entries.reduce(
    (totals, item) => ({
      kcal: totals.kcal + number(item.kcal),
      protein: totals.protein + number(item.protein),
      carbs: totals.carbs + number(item.carbs),
      fat: totals.fat + number(item.fat)
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 }
  );
}

function todayFoodLog(selected) {
  return selected.foodLog.filter((item) => isDateInActiveWeek(item.date || todayISO()));
}

function plannedMealEntries(selected) {
  return selected.nutritionPlan
    .map((item) => ({ item, log: mealWeekLog(item) }))
    .filter(({ item }) => item.published !== false)
    .filter(({ log }) => log.status === "Gegeten zoals plan")
    .map(({ item }) => ({
      name: item.meal,
      amount: 1,
      unit: "plan",
      grams: "",
      kcal: number(item.kcal),
      protein: number(item.protein),
      carbs: number(item.carbs),
      fat: number(item.fat),
      note: "Gegeten volgens plan"
    }));
}

function dailyNutritionEntries(selected) {
  return [...plannedMealEntries(selected), ...todayFoodLog(selected)];
}

function macroTotals(selected) {
  return sumFoodEntries(dailyNutritionEntries(selected));
}

function currency(value) {
  return number(value).toLocaleString("nl-NL", { style: "currency", currency: "EUR" });
}

function financeRates() {
  state.trainerFinance = state.trainerFinance && typeof state.trainerFinance === "object" ? state.trainerFinance : {};
  state.trainerFinance.rates = Array.isArray(state.trainerFinance.rates) ? state.trainerFinance.rates : [];
  if (!state.trainerFinance.rates.length) {
    state.trainerFinance.rates.push({ id: DEFAULT_RATE_ID, name: "Standaard sessie", amount: 60 });
  }
  return state.trainerFinance.rates;
}

function rateById(rateId) {
  return financeRates().find((rate) => rate.id === rateId);
}

function rateOptions(selectedRateId = "") {
  return financeRates()
    .map((rate) => `<option value="${rate.id}" ${rate.id === selectedRateId ? "selected" : ""}>${rate.name} - ${currency(rate.amount)}</option>`)
    .join("");
}

function financeAdminItems() {
  state.trainerFinance = state.trainerFinance && typeof state.trainerFinance === "object" ? state.trainerFinance : {};
  state.trainerFinance.adminItems = Array.isArray(state.trainerFinance.adminItems) ? state.trainerFinance.adminItems : [];
  return state.trainerFinance.adminItems;
}

function appointmentAmount(appointment) {
  if (appointment.amount !== "" && appointment.amount !== undefined && appointment.amount !== null) return number(appointment.amount);
  return 0;
}

function packageByValue(value) {
  const clean = String(value || "").trim();
  return CLIENT_PACKAGES.find((item) => item.id === clean || item.label === clean);
}

function packageLabel(value) {
  const clean = String(value || "").trim();
  if (!clean) return "Geen pakket gekozen";
  return packageByValue(clean)?.label || clean;
}

function packageAmount(value) {
  const found = packageByValue(value);
  return found && found.amount !== "" && found.amount !== undefined ? number(found.amount, 0) : "";
}

function clientPackageLabel(selected) {
  return packageLabel(selected?.profile?.package || selected?.package || "");
}

function clientPackageAmount(selected) {
  return packageAmount(selected?.profile?.package || selected?.package || "");
}

function packageOptions(selectedValue = "") {
  const clean = String(selectedValue || "").trim();
  const hasCustom = clean && !CLIENT_PACKAGES.some((item) => item.id === clean || item.label === clean);
  return `${CLIENT_PACKAGES.map((item) => {
    const selected = clean === item.id || clean === item.label;
    const price = item.amount !== "" && item.amount !== undefined ? ` - ${currency(item.amount)} p/m` : "";
    return `<option value="${escapeHTML(item.id || "")}" ${selected ? "selected" : ""}>${escapeHTML(item.label)}${price}</option>`;
  }).join("")}${hasCustom ? `<option value="${escapeHTML(clean)}" selected>${escapeHTML(clean)}</option>` : ""}`;
}

function readImageFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 1280;
        const scale = Math.min(1, maxSide / Math.max(img.width || maxSide, img.height || maxSide));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round((img.width || maxSide) * scale));
        canvas.height = Math.max(1, Math.round((img.height || maxSide) * scale));
        const context = canvas.getContext("2d");
        context.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.onerror = () => resolve(String(reader.result || ""));
      img.src = String(reader.result || "");
    };
    reader.onerror = () => reject(reader.error || new Error("Foto lezen mislukt."));
    reader.readAsDataURL(file);
  });
}

function paymentStatus(appointment) {
  return appointment?.paymentStatus === "paid" ? "paid" : "unpaid";
}

function paymentStatusLabel(status) {
  return status === "paid" ? "Betaald" : "Niet betaald";
}

function paymentStatusOptions(selectedStatus = "unpaid") {
  return ["unpaid", "paid"]
    .map((status) => `<option value="${status}" ${status === selectedStatus ? "selected" : ""}>${paymentStatusLabel(status)}</option>`)
    .join("");
}

function statusBadge(status) {
  const clean = status === "paid" ? "paid" : "unpaid";
  return `<span class="status-badge ${clean}">${paymentStatusLabel(clean)}</span>`;
}

function adminTypeLabel(type) {
  return ADMIN_TYPES[type] || "Administratie";
}

function appointmentTypes() {
  state.trainerFinance = state.trainerFinance && typeof state.trainerFinance === "object" ? state.trainerFinance : {};
  state.trainerFinance.appointmentTypes = Array.isArray(state.trainerFinance.appointmentTypes) ? state.trainerFinance.appointmentTypes : DEFAULT_APPOINTMENT_TYPES.map((item) => ({ ...item }));
  if (!state.trainerFinance.appointmentTypes.length) state.trainerFinance.appointmentTypes = DEFAULT_APPOINTMENT_TYPES.map((item) => ({ ...item }));
  return state.trainerFinance.appointmentTypes;
}

function appointmentTypeById(typeId) {
  return appointmentTypes().find((item) => item.id === typeId);
}

function appointmentTypeOptions(selectedTypeId = "") {
  return appointmentTypes()
    .map((type) => `<option value="${type.id}" ${type.id === selectedTypeId ? "selected" : ""}>${escapeHTML(type.name)}${type.duration ? ` - ${type.duration} min` : ""}${type.price !== "" && type.price !== undefined ? ` - ${currency(type.price)}` : ""}</option>`)
    .join("");
}

function openAppointmentModal(options = {}) {
  const form = $("#appointmentForm");
  if (!form || !isTrainer()) return false;
  if (!state.clients.length) {
    alert("Voeg eerst een lid toe voordat je een afspraak plant.");
    return false;
  }
  if (options.date && form.elements.date) form.elements.date.value = options.date;
  if (options.time && options.time !== "no-time" && form.elements.time) form.elements.time.value = options.time;
  if (!document.getElementById("appointmentFormHome")) {
    const marker = document.createElement("span");
    marker.id = "appointmentFormHome";
    marker.hidden = true;
    form.parentNode?.insertBefore(marker, form);
  }
  document.body.appendChild(form);
  document.body.classList.add("appointment-modal-open");
  setTimeout(() => form.elements.clientId?.focus(), 0);
  return true;
}

function closeAppointmentModal() {
  const form = $("#appointmentForm");
  const marker = $("#appointmentFormHome");
  if (form && marker?.parentNode && form.parentNode !== marker.parentNode) {
    marker.parentNode.insertBefore(form, marker.nextSibling);
  }
  document.body.classList.remove("appointment-modal-open");
}

function applyAppointmentTypeToForm(typeId, options = {}) {
  const form = $("#appointmentForm");
  const type = appointmentTypeById(typeId);
  if (!form || !type) return false;
  if (!openAppointmentModal(options)) return false;
  if (options.date && form.elements.date) form.elements.date.value = options.date;
  if (options.time && options.time !== "no-time" && form.elements.time) form.elements.time.value = options.time;
  if (form.elements.appointmentTypeId) form.elements.appointmentTypeId.value = type.id;
  if (form.elements.type) form.elements.type.value = type.name || "";
  if (form.elements.location) form.elements.location.value = type.location || "";
  if (form.elements.amount) form.elements.amount.value = "";
  return true;
}

function clientNameById(clientId) {
  if (!clientId) return "Geen client";
  return state.clients.find((item) => item.id === clientId)?.name || "Onbekende client";
}

function legacyInvoiceNumber(item) {
  const datePart = String(item.date || todayISO()).replace(/-/g, "");
  const idPart = String(item.id || "").replace(/[^a-z0-9]/gi, "").slice(-5).toUpperCase() || "00001";
  return `FMZ-${datePart}-${idPart}`;
}

function invoiceSequenceFromNumber(invoiceNo) {
  const match = String(invoiceNo || "").match(/^FMZ-\d{4}-(\d+)$/i);
  return match ? number(match[1], 0) : 0;
}

function highestInvoiceNumberSequence(invoiceNumbers) {
  return invoiceNumbers.reduce((max, invoiceNo) => Math.max(max, invoiceSequenceFromNumber(invoiceNo)), 0);
}

function nextInvoiceNumber(finance = state.trainerFinance) {
  finance.invoiceSequenceNext = Math.max(number(finance.invoiceSequenceNext, 1) || 1, 1);
  const year = new Date().getFullYear();
  const invoiceNo = `FMZ-${year}-${String(finance.invoiceSequenceNext).padStart(2, "0")}`;
  finance.invoiceSequenceNext += 1;
  return invoiceNo;
}

function invoiceNumber(item) {
  if (item?.invoiceNo) return item.invoiceNo;
  if (item?.type === "invoice") {
    item.invoiceNo = nextInvoiceNumber();
    saveState();
    return item.invoiceNo;
  }
  return legacyInvoiceNumber(item);
}

function appointmentMonthSequence(selected, appointment) {
  if (!selected || !appointment?.date) return 1;
  const month = monthKey(appointment.date);
  const appointments = (selected.appointments || [])
    .filter((item) => item.date && monthKey(item.date) === month)
    .sort((a, b) => `${a.date || ""} ${a.time || ""} ${a.id || ""}`.localeCompare(`${b.date || ""} ${b.time || ""} ${b.id || ""}`));
  const index = appointments.findIndex((item) => item.id === appointment.id);
  return index >= 0 ? index + 1 : appointments.length + 1;
}

function invoiceDescriptionFromAppointment(appointment) {
  const dateLabel = appointment.date ? formatLongDutchDate(appointment.date) : "datum onbekend";
  const timeLabel = appointment.time ? ` om ${appointment.time}` : "";
  const selected = state.clients.find((item) => item.appointments?.some((appt) => appt.id === appointment.id));
  const packageText = selected ? clientPackageLabel(selected) : "";
  const sequence = selected ? appointmentMonthSequence(selected, appointment) : 1;
  const monthText = appointment.date ? monthLabel(monthKey(appointment.date)) : "maand onbekend";
  return `Afspraak ${sequence} (${monthText}) | ${packageText && packageText !== "Geen pakket gekozen" ? `Pakket: ${packageText}` : "Pakket nog niet gekozen"} | ${appointment.type || "Afspraak"} - ${dateLabel}${timeLabel}`;
}

function createAppointmentAdminItem(selected, appointment) {
  const id = `invoice-${Date.now()}${Math.random().toString(16).slice(2)}`;
  return {
    id,
    type: "invoice",
    clientId: selected.id,
    appointmentId: appointment.id,
    description: invoiceDescriptionFromAppointment(appointment),
    date: appointment.date || todayISO(),
    dueDate: addDaysISO(appointment.date || todayISO(), number(invoiceSettings().paymentTermDays, 14)),
    amount: "",
    status: paymentStatus(appointment),
    invoiceNo: nextInvoiceNumber()
  };
}

function syncAppointmentAdminItem(selected, appointment) {
  if (!selected || !appointment) return null;
  appointment.adminItemSuppressed = false;
  appointment.monthSequence = appointmentMonthSequence(selected, appointment);
  const items = financeAdminItems();
  let item = appointment.adminItemId ? items.find((entry) => entry.id === appointment.adminItemId) : null;
  if (!item) {
    item = createAppointmentAdminItem(selected, appointment);
    appointment.adminItemId = item.id;
    items.push(item);
  }
  if (!item) return null;
  item.type = "invoice";
  item.clientId = selected.id;
  item.appointmentId = appointment.id;
  item.appointmentSequence = appointment.monthSequence;
  item.appointmentMonth = monthKey(appointment.date || item.date || todayISO());
  item.description = invoiceDescriptionFromAppointment(appointment);
  item.date = appointment.date || item.date || todayISO();
  item.dueDate ||= addDaysISO(item.date, 14);
  if (item.amount === undefined || item.amount === null) item.amount = "";
  item.status = paymentStatus(appointment);
  return item;
}

function syncAppointmentFromAdminItem(item) {
  if (!item?.appointmentId || !item.clientId) return;
  const appointment = findAppointment(item.clientId, item.appointmentId);
  if (!appointment) return;
  appointment.paymentStatus = item.status === "paid" ? "paid" : "unpaid";
  if (item.amount !== "" && item.amount !== undefined) appointment.amount = number(item.amount, 0);
}

function ensureAppointmentAdminItems() {
  let changed = false;
  state.clients.forEach((selected) => {
    selected.appointments.forEach((appointment) => {
      const linkedItemExists = appointment.adminItemId && financeAdminItems().some((item) => item.id === appointment.adminItemId);
      if (!linkedItemExists && !appointment.adminItemSuppressed) {
        syncAppointmentAdminItem(selected, appointment);
        changed = true;
      } else if (linkedItemExists && !appointment.adminItemSuppressed) {
        const before = JSON.stringify(financeAdminItems().find((item) => item.id === appointment.adminItemId) || {});
        syncAppointmentAdminItem(selected, appointment);
        const after = JSON.stringify(financeAdminItems().find((item) => item.id === appointment.adminItemId) || {});
        if (before !== after) changed = true;
      }
    });
  });
  return changed;
}

function resetFinanceOnly() {
  state.trainerFinance = state.trainerFinance && typeof state.trainerFinance === "object" ? state.trainerFinance : {};
  state.trainerFinance.rates = [{ id: DEFAULT_RATE_ID, name: "Standaard sessie", amount: 60 }];
  state.clients.forEach((selected) => {
    selected.appointments.forEach((appointment) => {
      appointment.rateId = "";
      appointment.rateName = "";
      appointment.amount = "";
      appointment.paymentStatus = "unpaid";
    });
  });
  financeAdminItems().forEach((item) => {
    if (item.appointmentId) {
      item.amount = "";
      item.status = "unpaid";
    }
  });
}

function resetAdministrationOnly() {
  state.trainerFinance = state.trainerFinance && typeof state.trainerFinance === "object" ? state.trainerFinance : {};
  state.trainerFinance.adminItems = [];
  state.clients.forEach((selected) => {
    selected.appointments.forEach((appointment) => {
      delete appointment.adminItemId;
      appointment.adminItemSuppressed = true;
    });
  });
}

function cloneTrainingExercise(exercise, schemaName) {
  const copy = JSON.parse(JSON.stringify(exercise));
  copy.id = `training-${Date.now()}${Math.random().toString(16).slice(2)}`;
  copy.schemaName = schemaName;
  copy.actualSets = "";
  copy.actualReps = "";
  copy.actualWeight = "";
  copy.notes = "";
  copy.logsByWeek = {};
  return copy;
}

function cloneNutritionMeal(meal, schemaName) {
  const copy = JSON.parse(JSON.stringify(meal));
  copy.id = `meal-${Date.now()}${Math.random().toString(16).slice(2)}`;
  copy.schemaName = schemaName;
  copy.status = "";
  copy.alternative = "";
  copy.logsByWeek = {};
  return copy;
}

function copyTrainingSchemaToClient(targetClientId) {
  const source = client();
  const target = state.clients.find((item) => item.id === targetClientId);
  if (!hasSelectedClient(source) || !target || !source.trainingPlan.length) return false;
  const sourceName = source.trainingPlan[0]?.schemaName || "Trainingsschema";
  const schemaName = `Kopie van ${sourceName}`;
  target.trainingPlan.push(...source.trainingPlan.map((exercise) => cloneTrainingExercise(exercise, schemaName)));
  state.ui.selectedClientId = target.id;
  return true;
}

function copyNutritionSchemaToClient(targetClientId) {
  const source = client();
  const target = state.clients.find((item) => item.id === targetClientId);
  if (!hasSelectedClient(source) || !target || !source.nutritionPlan.length) return false;
  const sourceName = source.nutritionPlan[0]?.schemaName || "Voedingsschema";
  const schemaName = `Kopie van ${sourceName}`;
  target.nutritionPlan.push(...source.nutritionPlan.map((meal) => cloneNutritionMeal(meal, schemaName)));
  state.ui.selectedClientId = target.id;
  return true;
}

function invoiceSettings() {
  state.trainerFinance ||= {};
  state.trainerFinance.invoiceSettings ||= {};
  return state.trainerFinance.invoiceSettings;
}

function invoiceLogoSource(settings) {
  const raw = String(settings.logoUrl || "").trim();
  if (!raw || raw.includes("assets/fit-met-zorge-logo-cropped.png")) return FMZ_INVOICE_LOGO_URL;
  try {
    return new URL(raw, window.location.href).href;
  } catch {
    return FMZ_INVOICE_LOGO_URL;
  }
}

function invoiceLogoMarkup(settings) {
  const fallback = `<div class="invoice-logo-fallback"><div class="bar"></div><div class="logo-line"><span class="weight-mark">|||</span><strong>FIT MET ZORGE</strong><span class="weight-mark">|||</span></div><small>Fit met Zorge zonder zorgen</small><div class="bar"></div></div>`;
  return `<div class="invoice-logo-wrap"><img src="${escapeHTML(invoiceLogoSource(settings))}" alt="${escapeHTML(settings.businessName || "Fit Met Zorge")}" onerror="this.style.display='none';this.nextElementSibling.style.display='grid';" /><div style="display:none">${fallback}</div></div>`;
}

function invoiceHTML(item) {
  const trainer = state.trainerAccount || {};
  const settings = invoiceSettings();
  const selectedClient = state.clients.find((clientItem) => clientItem.id === item.clientId);
  const clientName = clientNameById(item.clientId);
  const packageText = selectedClient ? clientPackageLabel(selectedClient) : "Geen pakket gekozen";
  const amount = number(item.amount, 0);
  const vatPercent = number(settings.vatPercent, 0);
  const baseAmount = vatPercent ? amount / (1 + vatPercent / 100) : amount;
  const vatAmount = amount - baseAmount;
  const invoiceNo = invoiceNumber(item);
  return `<!doctype html>
<html lang="nl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Factuur ${escapeHTML(invoiceNo)}</title>
  <style>
    body { margin: 0; background: #f4f7fa; color: #101827; font-family: Arial, sans-serif; }
    .invoice { width: min(840px, calc(100% - 32px)); margin: 24px auto; background: #fff; border: 1px solid #dbe3eb; border-radius: 10px; padding: 34px; }
    .top { display: flex; justify-content: space-between; gap: 24px; border-bottom: 2px solid #d7b24d; padding-bottom: 18px; }
    h1 { margin: 0; font-size: 34px; }
    h2 { margin: 26px 0 8px; font-size: 16px; }
    p { margin: 4px 0; color: #516174; }
    .brand { color: #c89312; font-weight: 800; font-size: 20px; }
    .invoice-logo-wrap img { max-width: 190px; max-height: 90px; object-fit: contain; margin-bottom: 10px; }
    .invoice-logo-fallback { width: 210px; max-width: 100%; display: grid; gap: 8px; margin-bottom: 12px; color: #8a6500; text-align: center; font-weight: 900; }
    .invoice-logo-fallback .bar { height: 3px; background: #8a6500; }
    .invoice-logo-fallback .logo-line { display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 18px; letter-spacing: 0; }
    .invoice-logo-fallback .weight-mark { font-weight: 950; letter-spacing: 2px; }
    .invoice-logo-fallback small { color: #8a6500; font-size: 11px; }
    .meta { text-align: right; }
    table { width: 100%; border-collapse: collapse; margin-top: 22px; }
    th, td { border-bottom: 1px solid #dbe3eb; padding: 12px; text-align: left; }
    th { background: #eef3f7; color: #516174; font-size: 12px; text-transform: uppercase; }
    .total { display: grid; justify-content: end; margin-top: 20px; }
    .total div { min-width: 260px; display: flex; justify-content: space-between; gap: 24px; border-top: 1px solid #dbe3eb; padding: 10px 0; font-weight: 800; }
    .status { display: inline-block; border-radius: 999px; padding: 7px 12px; background: ${item.status === "paid" ? "#e8f6ef" : "#fff7dc"}; color: ${item.status === "paid" ? "#157a4f" : "#8a6200"}; font-weight: 800; }
    .actions { width: min(840px, calc(100% - 32px)); margin: 0 auto 24px; display: flex; justify-content: flex-end; }
    button { min-height: 40px; border: 0; border-radius: 8px; background: #c89312; color: #111; padding: 9px 14px; font-weight: 800; cursor: pointer; }
    @media print { body { background: #fff; } .invoice { border: 0; margin: 0; width: 100%; border-radius: 0; } .actions { display: none; } }
  </style>
</head>
<body>
  <div class="invoice">
    <div class="top">
      <div>
        ${invoiceLogoMarkup(settings)}
        <div class="brand">${escapeHTML(settings.businessName || "Fit Met Zorge")}</div>
        <h1>Factuur</h1>
        <p>${escapeHTML(settings.ownerName || trainer.name || "Trainer")}</p>
        <p>${escapeHTML(settings.email || trainer.email || "")}</p>
        <p>${escapeHTML(settings.phone || "")}</p>
        <p>${escapeHTML([settings.address, settings.postalCity, settings.country].filter(Boolean).join(", "))}</p>
        ${settings.vatNumber ? `<p><strong>BTW</strong> ${escapeHTML(settings.vatNumber)}</p>` : ""}
        ${settings.chamberNumber ? `<p><strong>KvK</strong> ${escapeHTML(settings.chamberNumber)}</p>` : ""}
        ${settings.iban ? `<p><strong>IBAN</strong> ${escapeHTML(settings.iban)}</p>` : ""}
      </div>
      <div class="meta">
        <p><strong>Factuurnummer</strong><br>${escapeHTML(invoiceNo)}</p>
        <p><strong>Factuurdatum</strong><br>${escapeHTML(formatLongDutchDate(item.date || todayISO()))}</p>
        <p><strong>Vervaldatum</strong><br>${escapeHTML(item.dueDate ? formatLongDutchDate(item.dueDate) : "-")}</p>
        <p><span class="status">${paymentStatusLabel(item.status)}</span></p>
      </div>
    </div>
    <h2>Factuur aan</h2>
    <p><strong>${escapeHTML(clientName)}</strong></p>
    <p><strong>Pakket:</strong> ${escapeHTML(packageText)}</p>
    ${item.appointmentSequence ? `<p><strong>Afspraaknummer deze maand:</strong> ${escapeHTML(item.appointmentSequence)} (${escapeHTML(monthLabel(item.appointmentMonth || monthKey(item.date || "")))})</p>` : ""}
    <table>
      <thead>
        <tr>
          <th>Omschrijving</th>
          <th>Datum</th>
          <th>Bedrag</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>${escapeHTML(item.description)}</td>
          <td>${escapeHTML(formatLongDutchDate(item.date || todayISO()))}</td>
          <td>${currency(amount)}</td>
        </tr>
      </tbody>
    </table>
    <div class="total">
      ${vatPercent ? `<div><span>Bedrag excl. btw</span><span>${currency(baseAmount)}</span></div><div><span>BTW ${fmt(vatPercent)}%</span><span>${currency(vatAmount)}</span></div>` : ""}
      <div><span>Totaal</span><span>${currency(amount)}</span></div>
    </div>
    ${settings.note ? `<p>${escapeHTML(settings.note)}</p>` : ""}
  </div>
  <div class="actions"><button onclick="window.print()">Print of opslaan als PDF</button></div>
</body>
</html>`;
}

function downloadInvoice(adminItemId) {
  const item = financeAdminItems().find((entry) => entry.id === adminItemId && entry.type === "invoice");
  if (!item) return;
  const blob = new Blob([invoiceHTML(item)], { type: "text/html;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${invoiceNumber(item)}-${clientNameById(item.clientId).replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "client"}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function allAppointments() {
  return state.clients.flatMap((item) =>
    item.appointments.map((appt) => ({
      ...appt,
      source: appt,
      clientId: item.id,
      clientName: item.name
    }))
  );
}

function monthKey(dateValue) {
  return dateValue ? dateValue.slice(0, 7) : "Geen datum";
}

function monthLabel(key) {
  if (!/^\d{4}-\d{2}$/.test(key)) return key;
  const date = new Date(`${key}-01T12:00:00`);
  return date.toLocaleDateString("nl-NL", { month: "long", year: "numeric" });
}

function findAppointment(clientId, appointmentId) {
  const selected = state.clients.find((item) => item.id === clientId);
  return selected?.appointments.find((item) => item.id === appointmentId);
}

function nextAppointment(selected) {
  const nowKey = todayISO();
  return selected.appointments
    .filter((item) => item.date >= nowKey)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0];
}

function statusClass(value, target) {
  if (!target || value === "") return "";
  const ratio = Number(value) / Number(target);
  if (ratio >= 0.95) return "ok";
  if (ratio >= 0.75) return "warn";
  return "bad";
}

function statusText(value, target) {
  if (!target || value === "") return "-";
  const ratio = Number(value) / Number(target);
  if (ratio >= 0.95) return "Goed";
  if (ratio >= 0.75) return "Werk aan";
  return "Laag";
}

function goalPills(items) {
  return items
    .map(([label, value, unit = ""]) => `<span class="goal-pill">${label}: ${value === "" || value === undefined ? "-" : fmt(value, unit === "u" || unit === "L" || unit === "kg" ? 1 : 0)}${unit}</span>`)
    .join("");
}

function isTrainer() {
  return state.ui.loggedIn && state.ui.role === "trainer";
}

function isLoggedIn() {
  return Boolean(state.ui.loggedIn);
}

function allowedViews() {
  return NAV[state.ui.role] || [];
}

function canAccessView(id) {
  return allowedViews().some(([viewId]) => viewId === id);
}

function isOnlineMode() {
  return Boolean(supabaseClient);
}

function syncStatus(text, stateName = "") {
  const target = $("#syncStatus");
  if (!target) return;
  target.textContent = text;
  target.dataset.state = stateName;
}

function renderOnlineStatus() {
  const status = $("#onlineStatus");
  if (status) {
    status.textContent = isOnlineMode()
      ? "Online modus actief: accounts en data synchroniseren via Supabase."
      : "Demo modus: vul config.js met Supabase-gegevens om accounts tussen apparaten te synchroniseren.";
  }
  if (!isOnlineMode()) {
    syncStatus("Lokale demo");
  } else if (onlineErrorMessage) {
    syncStatus(onlineErrorMessage, "error");
  } else {
    syncStatus(onlineReady ? "Online opgeslagen" : (isLoggedIn() && onlineProfile ? "Online verbinden..." : "Online klaar"), onlineReady ? "ok" : "");
  }
}

function remoteStateSnapshot() {
  const snapshot = JSON.parse(JSON.stringify(state));
  snapshot.ui = {
    ...snapshot.ui,
    loggedIn: false,
    authEmail: "",
    authName: "",
    role: "trainer"
  };
  if (snapshot.trainerAccount) {
    snapshot.trainerAccount.password = "";
  }
  snapshot.clients.forEach((item) => {
    item.password = "";
  });
  return snapshot;
}

function trainerWorkspaceId() {
  if (!onlineProfile) return "";
  return onlineProfile.role === "trainer" ? onlineProfile.id : onlineProfile.trainer_id;
}

function scheduleCloudSave() {
  if (!isOnlineMode() || !onlineReady || !onlineProfile || hydratingFromCloud) return;
  window.clearTimeout(cloudSaveTimer);
  cloudSaveTimer = window.setTimeout(() => {
    saveStateToCloud();
  }, 650);
}

async function saveStateToCloud() {
  if (!isOnlineMode() || !onlineProfile) return { ok: true };
  const trainerId = trainerWorkspaceId();
  if (!trainerId) return { ok: false, error: new Error("Geen trainerworkspace gevonden.") };
  syncStatus("Online opslaan...");
  try {
    const payload = {
      state: remoteStateSnapshot(),
      updated_at: new Date().toISOString()
    };
    const { error } = onlineProfile.role === "trainer"
      ? await supabaseClient
          .from("coach_workspaces")
          .upsert({ trainer_id: trainerId, ...payload }, { onConflict: "trainer_id" })
      : await supabaseClient
          .from("coach_workspaces")
          .update(payload)
          .eq("trainer_id", trainerId);
    if (error) throw error;
  } catch (error) {
    onlineErrorMessage = "Opslaan mislukt";
    syncStatus("Opslaan mislukt", "error");
    console.error(error);
    return { ok: false, error };
  }
  onlineErrorMessage = "";
  syncStatus("Online opgeslagen", "ok");
  return { ok: true };
}

function profileDisplayName(user, fallback = "") {
  return fallback || user?.user_metadata?.name || user?.email?.split("@")[0] || "Gebruiker";
}

function cleanEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function createOnlineTrainerState(profile) {
  const fresh = seedState();
  fresh.clients = [];
  fresh.trainerAccount = {
    name: profile.name,
    email: profile.email,
    password: ""
  };
  fresh.ui = {
    ...fresh.ui,
    loggedIn: true,
    role: "trainer",
    authEmail: profile.email,
    authName: profile.name,
    selectedClientId: "",
    theme: "dark"
  };
  return normalizeState(fresh);
}

async function ensureOnlineProfile(roleHint = "", nameHint = "") {
  const { data: userData, error: userError } = await supabaseClient.auth.getUser();
  if (userError || !userData?.user) throw userError || new Error("Geen actieve gebruiker gevonden.");
  const user = userData.user;
  const email = cleanEmail(user.email);
  const { data: existing, error: existingError } = await supabaseClient
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  if (existingError) throw existingError;
  if (existing) {
    onlineProfile = existing;
    return existing;
  }

  const role = roleHint || user.user_metadata?.role || "client";
  const name = profileDisplayName(user, nameHint);
  if (role === "trainer") {
    const profile = {
      id: user.id,
      role: "trainer",
      name,
      email
    };
    const { data, error } = await supabaseClient
      .from("profiles")
      .insert(profile)
      .select("*")
      .single();
    if (error) throw error;
    onlineProfile = data;
    const trainerState = createOnlineTrainerState(data);
    await supabaseClient
      .from("coach_workspaces")
      .upsert({ trainer_id: data.id, state: trainerState, updated_at: new Date().toISOString() }, { onConflict: "trainer_id" });
    return data;
  }

  const { data, error } = await supabaseClient
    .rpc("accept_client_invite", { display_name: name })
    .single();
  if (error) throw error;
  onlineProfile = data;
  return data;
}

function applyOnlineState(remoteState, profile) {
  hydratingFromCloud = true;
  state = normalizeState(remoteState || seedState());
  state.ui.loggedIn = true;
  state.ui.role = profile.role;
  state.ui.authEmail = profile.email;
  state.ui.authName = profile.name;
  state.ui.theme = state.ui.theme === "light" ? "light" : "dark";
  if (profile.role === "trainer") {
    state.trainerAccount = { name: profile.name, email: profile.email, password: "" };
    currentView = "trainer-dashboard";
  } else {
    const linkedClient = state.clients.find((item) => item.id === profile.client_id) || state.clients.find((item) => item.email === profile.email);
    if (linkedClient) {
      linkedClient.registered = true;
      state.ui.selectedClientId = linkedClient.id;
    }
    currentView = "client-home";
  }
  onlineProfile = profile;
  onlineReady = true;
  onlineErrorMessage = "";
  renderNav();
  renderAll();
  showView(currentView);
  hydratingFromCloud = false;
}

async function loadOnlineWorkspace(profile) {
  const trainerId = profile.role === "trainer" ? profile.id : profile.trainer_id;
  if (!trainerId) throw new Error("Dit lid is nog niet gekoppeld aan een trainer.");
  syncStatus("Online laden...");
  const { data, error } = await supabaseClient
    .from("coach_workspaces")
    .select("state")
    .eq("trainer_id", trainerId)
    .maybeSingle();
  if (error) throw error;
  if (!data?.state && profile.role !== "trainer") {
    throw new Error("Je account is nog niet gekoppeld aan een trainerworkspace.");
  }
  const remoteState = data?.state || createOnlineTrainerState(profile);
  if (!data?.state && profile.role === "trainer") {
    await supabaseClient
      .from("coach_workspaces")
      .upsert({ trainer_id: profile.id, state: remoteState, updated_at: new Date().toISOString() }, { onConflict: "trainer_id" });
  }
  applyOnlineState(remoteState, profile);
}

async function hydrateOnlineUser(roleHint = "", nameHint = "") {
  if (!isOnlineMode()) return false;
  try {
    const profile = await ensureOnlineProfile(roleHint, nameHint);
    await loadOnlineWorkspace(profile);
    return true;
  } catch (error) {
    onlineReady = false;
    onlineErrorMessage = "Online fout";
    syncStatus("Online fout", "error");
    throw error;
  }
}

async function inviteClientOnline(profile) {
  if (!isOnlineMode() || !onlineProfile || onlineProfile.role !== "trainer") return null;
  const { data } = await supabaseClient.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error("Log opnieuw in om een uitnodiging te sturen.");
  const response = await fetch(`${SUPABASE_URL}/functions/v1/${INVITE_FUNCTION_NAME}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: SUPABASE_ANON_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      clientId: profile.id,
      email: profile.email,
      name: profile.name,
      redirectTo: APP_AUTH_REDIRECT_URL,
      resend: true
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || "Uitnodigingsmail kon niet worden verzonden.");
  }
  return payload;
}

function updateRememberControls() {
  const remember = rememberLoginEnabled();
  document.querySelectorAll('input[name="remember"]').forEach((input) => {
    input.checked = remember;
  });
  try {
    const details = JSON.parse(safeLocalGet(REMEMBER_DETAILS_KEY) || "{}");
    if (details.email) {
      $("#loginForm").elements.email.value = details.email;
      $("#loginForm").elements.role.value = details.role || "trainer";
    }
  } catch {
    // Ignore malformed remembered account data.
  }
}

function showAuthPanel(mode) {
  document.querySelectorAll("[data-auth-mode]").forEach((button) => {
    button.classList.toggle("active", button.dataset.authMode === mode);
  });
  document.querySelectorAll("[data-auth-panel]").forEach((panel) => {
    panel.classList.toggle("active", panel.dataset.authPanel === mode);
  });
  ["loginMessage", "registerMessage", "forgotPasswordMessage", "setPasswordMessage"].forEach((id) => {
    const message = $(`#${id}`);
    if (message) {
      message.textContent = "";
      message.className = "login-message";
    }
  });
}

function requirePasswordSetup(context = "invite") {
  passwordSetupRequired = true;
  passwordSetupContext = context;
  const title = $("#setPasswordTitle");
  const intro = $("#setPasswordIntro");
  if (context === "recovery") {
    if (title) title.textContent = "Nieuw wachtwoord instellen";
    if (intro) intro.textContent = "Kies een nieuw wachtwoord voor je account. Daarna kun je weer normaal inloggen.";
  } else {
    if (title) title.textContent = "Maak je wachtwoord aan";
    if (intro) intro.textContent = "Je uitnodiging is geopend. Kies nu een eigen wachtwoord, zodat je later normaal kunt inloggen met e-mail en wachtwoord.";
  }
  showAuthPanel("set-password");
  renderRoleVisibility();
}

function finishPasswordSetup() {
  passwordSetupRequired = false;
  passwordSetupContext = "";
  window.history.replaceState({}, document.title, window.location.pathname);
}

function loginAs(role, email, name) {
  state.ui.loggedIn = true;
  state.ui.role = role;
  state.ui.authEmail = email;
  state.ui.authName = name;
  if (role === "client") {
    const selected = state.clients.find((item) => item.email === email);
    if (selected) state.ui.selectedClientId = selected.id;
  }
  currentView = role === "trainer" ? "trainer-dashboard" : "client-home";
  renderNav();
  renderAll();
  showView(currentView);
}

function logout() {
  state.ui.loggedIn = false;
  state.ui.authEmail = "";
  state.ui.authName = "";
  state.ui.role = "trainer";
  currentView = "trainer-dashboard";
  renderAll();
}

function renderNav() {
  const nav = $("#nav");
  const items = allowedViews();
  if (!items.some(([id]) => id === currentView)) currentView = items[0][0];
  const currentLabel = items.find(([id]) => id === currentView)?.[1] || "Menu";
  nav.classList.toggle("menu-open", navMenuOpen);
  nav.innerHTML = `
    <button class="nav-arrow prev" data-nav-step="-1" type="button" aria-label="Vorige tab">‹</button>
    <div class="nav-menu-wrap">
      <button class="nav-current" data-nav-menu-toggle="true" aria-expanded="${navMenuOpen}" type="button" aria-label="Open tabmenu"><span>${currentLabel}</span><strong aria-hidden="true">^</strong></button>
      <div class="nav-track">
      ${items
        .map(([id, label]) => `<button class="nav-btn ${id === currentView ? "active" : ""}" data-view="${id}" type="button"><i>${escapeHTML(label.slice(0, 1))}</i><span>${escapeHTML(label)}</span></button>`)
        .join("")}
      </div>
    </div>
    <button class="nav-arrow next" data-nav-step="1" type="button" aria-label="Volgende tab">›</button>
  `;
}

function showView(id) {
  if (!isLoggedIn()) return;
  if (!canAccessView(id)) id = allowedViews()[0]?.[0] || "trainer-dashboard";
  currentView = id;
  document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active", view.id === id));
  renderNav();
  renderAll();
}

function renderSelectors() {
  const selected = client();
  const options = state.clients.length
    ? state.clients.map((item) => `<option value="${item.id}" ${item.id === selected.id ? "selected" : ""}>${escapeHTML(item.name)}</option>`).join("")
    : `<option value="">Geen leden</option>`;
  $("#clientSelect").innerHTML = options;
  $("#clientSelect").disabled = !state.clients.length;
  $("#clientSelect").closest(".field").style.display = isTrainer() ? "grid" : "none";
  $("#appointmentClient").innerHTML = options;
  $("#appointmentClient").disabled = !state.clients.length;
  const rateSelect = $("#appointmentRate");
  if (rateSelect) {
    rateSelect.innerHTML = `<option value="">Geen tarief</option>${rateOptions()}`;
  }
  const appointmentTypeSelect = $("#appointmentTypeSelect");
  if (appointmentTypeSelect) {
    appointmentTypeSelect.innerHTML = `<option value="">Kies afspraaksoort</option>${appointmentTypeOptions()}`;
  }
  const copyOptions = state.clients.length
    ? state.clients.map((item) => `<option value="${item.id}" ${item.id === selected.id ? "selected" : ""}>${escapeHTML(item.name)}${item.id === selected.id ? " (zelfde client)" : ""}</option>`).join("")
    : `<option value="">Geen leden</option>`;
  const trainingCopyTarget = $("#trainingCopyTarget");
  if (trainingCopyTarget) trainingCopyTarget.innerHTML = copyOptions;
  const nutritionCopyTarget = $("#nutritionCopyTarget");
  if (nutritionCopyTarget) nutritionCopyTarget.innerHTML = copyOptions;
  const financeClientFilter = $("#financeClientFilter");
  if (financeClientFilter) {
    financeClientFilter.innerHTML = `<option value="">Alle clienten</option>${state.clients.map((item) => `<option value="${item.id}" ${item.id === state.ui.financeClientId ? "selected" : ""}>${escapeHTML(item.name)}</option>`).join("")}`;
  }
  const adminClientFilter = $("#adminClientFilter");
  if (adminClientFilter) {
    adminClientFilter.innerHTML = `<option value="">Alle clienten</option>${state.clients.map((item) => `<option value="${item.id}" ${item.id === state.ui.financeClientId ? "selected" : ""}>${escapeHTML(item.name)}</option>`).join("")}`;
  }
  const financeAdminClient = $("#financeAdminClient");
  if (financeAdminClient) {
    financeAdminClient.innerHTML = `<option value="">Geen client</option>${state.clients.map((item) => `<option value="${item.id}">${escapeHTML(item.name)}</option>`).join("")}`;
  }
  const productOptions = PRODUCTS.map((item) => `<option value="${item.id}">${escapeHTML(item.name)}</option>`).join("");
  $("#productSelect").innerHTML = productOptions;
}

function renderTrainerDashboard() {
  const selected = client();
  const activeCount = state.clients.length;
  const apptCount = state.clients.reduce((sum, item) => sum + item.appointments.length, 0);
  const avgStepsAll = average(state.clients.flatMap((item) => weekArray(item, "stepsByWeek", "value").map((step) => step.value)));
  const attention = state.clients.filter((item) => {
    const stepsAvg = average(weekArray(item, "stepsByWeek", "value").map((step) => step.value));
    const sleepAvg = average(weekArray(item, "sleepByWeek", "hours", { quality: "", bed: "", wake: "" }).map((sleep) => sleep.hours));
    return (stepsAvg && stepsAvg < item.goals.steps * 0.8) || (sleepAvg && sleepAvg < item.goals.sleep * 0.8);
  }).length;

  $("#trainerKpis").innerHTML = [
    ["Clienten", activeCount, "gekoppeld"],
    ["Afspraken", apptCount, "ingepland"],
    ["Gem. stappen", fmt(avgStepsAll), "alle leden"],
    ["Aandacht", attention, "leden"]
  ]
    .map(([label, value, sub]) => `<div class="kpi"><span>${label}</span><strong>${value}</strong><small>${sub}</small></div>`)
    .join("");

  const today = todayISO();
  const todaysAppointments = allAppointments().filter((item) => item.date === today);
  const weekRevenue = allAppointments()
    .filter((item) => isDateInActiveWeek(item.date || ""))
    .reduce((sum, item) => sum + number(appointmentAmount(item.source || item), 0), 0);
  const selectedStats = hasSelectedClient(selected)
    ? {
        steps: average(weekArray(selected, "stepsByWeek", "value").map((step) => step.value)),
        sleep: average(weekArray(selected, "sleepByWeek", "hours", { quality: "", bed: "", wake: "" }).map((sleep) => sleep.hours)),
        water: weekWater(selected),
        weight: average(weekArray(selected, "dailyWeightByWeek", "value").map((item) => item.value))
      }
    : { steps: 0, sleep: 0, water: 0, weight: 0 };
  const previewGrid = $("#trainerPreviewGrid");
  if (previewGrid) {
    previewGrid.innerHTML = `
      <section class="panel preview-hero-panel">
        <p class="eyebrow">Vandaag</p>
        <h2>${todaysAppointments.length ? `${todaysAppointments.length} afspraak${todaysAppointments.length === 1 ? "" : "en"} vandaag` : "Rustige dag in de agenda"}</h2>
        <p class="muted">Alles wat leden invullen komt hier terug in dezelfde weekstructuur: training, voeding, trackers, agenda en administratie.</p>
        <div class="preview-actions">
          <button class="primary-btn" data-action="open-view" data-target="agenda" type="button">Agenda openen</button>
          <button class="secondary-btn" data-action="open-view" data-target="trackers" type="button">Trackers bekijken</button>
        </div>
      </section>
      <section class="panel preview-focus-panel">
        <p class="eyebrow">Geselecteerde client</p>
        <h2>${hasSelectedClient(selected) ? escapeHTML(selected.name) : "Geen client geselecteerd"}</h2>
        <div class="preview-mini-grid">
          <div><span>Stappen</span><strong>${fmt(selectedStats.steps)}</strong></div>
          <div><span>Slaap</span><strong>${fmt(selectedStats.sleep, 1)}u</strong></div>
          <div><span>Water</span><strong>${fmt(selectedStats.water, 1)}L</strong></div>
          <div><span>Gewicht</span><strong>${fmt(selectedStats.weight, 1)}kg</strong></div>
        </div>
      </section>
      <section class="panel preview-focus-panel">
        <p class="eyebrow">Financien</p>
        <h2>${currency(weekRevenue)}</h2>
        <p class="muted">Omzet uit afspraken in de huidige week.</p>
        <button class="secondary-btn" data-action="open-view" data-target="finance" type="button">Financien openen</button>
      </section>
    `;
  }

  const filter = $("#memberFilter").value;
  const rows = state.clients
    .filter((item) => {
      if (filter === "all") return true;
      if (filter === "today") {
        const today = todayISO();
        return item.appointments.some((appt) => appt.date === today);
      }
      const stepsAvg = average(weekArray(item, "stepsByWeek", "value").map((step) => step.value));
      const sleepAvg = average(weekArray(item, "sleepByWeek", "hours", { quality: "", bed: "", wake: "" }).map((sleep) => sleep.hours));
      return (stepsAvg && stepsAvg < item.goals.steps * 0.8) || (sleepAvg && sleepAvg < item.goals.sleep * 0.8);
    })
    .map((item) => {
      const stepsAvg = average(weekArray(item, "stepsByWeek", "value").map((step) => step.value));
      const sleepAvg = average(weekArray(item, "sleepByWeek", "hours", { quality: "", bed: "", wake: "" }).map((sleep) => sleep.hours));
      const wellbeingAvg = average(weekArray(item, "wellbeingByWeek", "energy", { stress: "", motivation: "", mood: "" }).map((entry) => (number(entry.energy) + number(entry.motivation) + (10 - number(entry.stress))) / 3));
      const appt = nextAppointment(item);
      return `
        <tr>
          <td><strong>${escapeHTML(item.name)}</strong><br><span class="muted">${escapeHTML(item.email)}</span></td>
          <td>${escapeHTML(item.goal || "-")}</td>
          <td>${escapeHTML(item.goals.kcalTraining)}/${escapeHTML(item.goals.kcalRest)}</td>
          <td><span class="status ${statusClass(stepsAvg, item.goals.steps)}">${statusText(stepsAvg, item.goals.steps)} ${fmt(stepsAvg)}</span></td>
          <td><span class="status ${statusClass(sleepAvg, item.goals.sleep)}">${statusText(sleepAvg, item.goals.sleep)} ${fmt(sleepAvg, 1)}u</span></td>
          <td>${fmt(wellbeingAvg, 1)}</td>
          <td>${fmt(weekWater(item), 1)}L</td>
          <td>${appt ? escapeHTML(`${appt.date} ${appt.time}`) : "-"}</td>
        </tr>
      `;
    })
    .join("");
  $("#memberTable").innerHTML = rows || `<tr><td colspan="8">${state.clients.length ? "Geen resultaten." : "Nog geen clienten gekoppeld. Voeg eerst een client toe."}</td></tr>`;

  return selected;
}

function renderClientHome() {
  const selected = client();
  if (!hasSelectedClient(selected)) {
    $("#clientSummary").innerHTML = emptyTrackerState("Er is nog geen client gekoppeld aan dit account.");
    return;
  }
  const totals = macroTotals(selected);
  const appt = nextAppointment(selected);
  const stepsAvg = average(weekArray(selected, "stepsByWeek", "value").map((step) => step.value));
  const sleepAvg = average(weekArray(selected, "sleepByWeek", "hours", { quality: "", bed: "", wake: "" }).map((sleep) => sleep.hours));
  const weightAvg = average(weekArray(selected, "dailyWeightByWeek", "value").map((item) => item.value));
  const profile = selected.profile || defaultClientProfileData();
  const todayIdx = todayIndex();
  const todaySteps = weekArray(selected, "stepsByWeek", "value")[todayIdx]?.value || "";
  const todayWater = weekWaterEntries(selected)[todayIdx]?.value || "";
  const todaySleep = weekArray(selected, "sleepByWeek", "hours", { quality: "", bed: "", wake: "" })[todayIdx] || {};
  const todayWellbeing = weekArray(selected, "wellbeingByWeek", "energy", { stress: "", motivation: "", mood: "" })[todayIdx] || {};
  const todayWeight = weekArray(selected, "dailyWeightByWeek", "value")[todayIdx]?.value || "";
  const stepGoal = number(selected.goals.steps, 10000) || 10000;
  const waterGoal = number(selected.goals.water, 2.5) || 2.5;
  const stepPercent = Math.max(0, Math.min(100, number(todaySteps) / stepGoal * 100));
  const waterPercent = Math.max(0, Math.min(100, number(todayWater) / waterGoal * 100));
  const scoreOptions = (value) => ["", 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    .map((option) => `<option value="${option}" ${String(option) === String(value || "") ? "selected" : ""}>${option || "-"}</option>`)
    .join("");

  $("#clientSummary").innerHTML = `
    <div class="client-preview-shell">
      <div class="client-preview-hero">
        <p class="eyebrow">Vandaag</p>
        <h1>Goedemorgen ${escapeHTML(selected.name.split(" ")[0] || selected.name)}.</h1>
        <p class="muted">${escapeHTML(selected.planSummary || "Je training staat klaar. Vul vandaag je training, voeding en trackers in.")}</p>
        <span class="status ok">Pakket: ${escapeHTML(clientPackageLabel(selected))}</span>
        <div class="client-preview-actions">
          <button class="primary-btn" data-action="open-view" data-target="training" type="button">Training starten</button>
          <button class="secondary-btn" data-action="open-view" data-target="nutrition" type="button">Voeding invullen</button>
          <button class="secondary-btn" data-action="open-view" data-target="trackers" type="button">Trackers invullen</button>
        </div>
      </div>

      <div class="client-preview-grid two">
        <section class="client-preview-card">
          <div class="client-row">
            <div>
              <h2>Stappen + water</h2>
              <p class="muted">Samen in een snelle tracker.</p>
            </div>
            <span class="status ok">Vandaag</span>
          </div>
          <div class="client-combined-circles">
            <div class="client-progress-circle" style="--progress:${stepPercent}%">
              <span><strong>${fmt(todaySteps)}</strong><small>van ${fmt(stepGoal)} stappen</small></span>
            </div>
            <div class="client-progress-circle water" style="--progress:${waterPercent}%">
              <span><strong>${fmt(todayWater, 1)}L</strong><small>van ${fmt(waterGoal, 1)}L water</small></span>
            </div>
          </div>
          <div class="client-row compact">
            <button class="primary-btn" data-water-day="${todayIdx}:0.25" type="button">+250 ml</button>
            <button class="secondary-btn" data-action="open-view" data-target="trackers" type="button">Alles invullen</button>
          </div>
        </section>

        <section class="client-preview-card highlight">
          <div class="client-row">
            <div>
              <h2>Welzijn check-in</h2>
              <p class="muted">Kies per onderdeel een score van 1 tot 10.</p>
            </div>
            <span class="status ${todayWellbeing.energy && todayWellbeing.stress && todayWellbeing.motivation ? "ok" : ""}">${todayWellbeing.energy ? "Ingevuld" : "Nog invullen"}</span>
          </div>
          <div class="client-form-grid">
            <label class="field"><span>Energie</span><select data-wellbeing-day="${todayIdx}" data-wellbeing="${todayIdx}:energy">${scoreOptions(todayWellbeing.energy)}</select></label>
            <label class="field"><span>Stress</span><select data-wellbeing-day="${todayIdx}" data-wellbeing="${todayIdx}:stress">${scoreOptions(todayWellbeing.stress)}</select></label>
            <label class="field"><span>Motivatie</span><select data-wellbeing-day="${todayIdx}" data-wellbeing="${todayIdx}:motivation">${scoreOptions(todayWellbeing.motivation)}</select></label>
            <label class="field"><span>Stemming</span><select data-wellbeing-day="${todayIdx}" data-wellbeing="${todayIdx}:mood">${["", "Goed", "Neutraal", "Laag"].map((value) => `<option value="${value}" ${value === (todayWellbeing.mood || "") ? "selected" : ""}>${value || "-"}</option>`).join("")}</select></label>
          </div>
          <button class="primary-btn wide-action" data-save-wellbeing-day="${todayIdx}" type="button">Welzijn opslaan</button>
          <span class="save-feedback" data-save-feedback="wellbeing-${todayIdx}"></span>
        </section>
      </div>

      <div class="client-preview-grid three">
        <section class="client-preview-card metric">
          <span class="muted">Slaap</span>
          <strong>${fmt(todaySleep.hours, 1)}u</strong>
          <small class="muted">Slaapcijfer ${todaySleep.quality || "-"}/10</small>
        </section>
        <section class="client-preview-card metric">
          <span class="muted">Daggewicht</span>
          <strong>${fmt(todayWeight, 1)}kg</strong>
          <small class="muted">Weekgemiddelde ${fmt(weightAvg, 1)}kg</small>
        </section>
        <section class="client-preview-card metric">
          <span class="muted">Volgende afspraak</span>
          <strong>${appt ? `${appt.time || "--:--"}` : "-"}</strong>
          <small class="muted">${appt ? `${escapeHTML(formatShortDate(appt.date))} | ${escapeHTML(appt.type || "Afspraak")}` : "Nog niet ingepland"}</small>
        </section>
      </div>

      <div class="client-preview-card">
        <h2>Mijn profielgegevens</h2>
        <div class="profile-summary-grid">
          <div><span>Telefoon</span><strong>${escapeHTML(profile.phone || "-")}</strong></div>
          <div><span>Geboortedatum</span><strong>${escapeHTML(profile.birthDate || "-")}</strong></div>
          <div><span>Lengte</span><strong>${fmt(profile.height, 1)} cm</strong></div>
          <div><span>Huidig gewicht</span><strong>${fmt(profile.currentWeight, 1)} kg</strong></div>
          <div><span>Adres</span><strong>${escapeHTML([profile.address, profile.postalCode, profile.city].filter(Boolean).join(", ") || "-")}</strong></div>
          <div><span>Noodcontact</span><strong>${escapeHTML([profile.emergencyName, profile.emergencyPhone].filter(Boolean).join(" - ") || "-")}</strong></div>
          <div><span>Pakket</span><strong>${escapeHTML(clientPackageLabel(selected))}</strong></div>
          <div><span>Blessures/opmerkingen</span><strong>${escapeHTML(profile.injuries || "-")}</strong></div>
        </div>
      </div>
    </div>
  `;
}

function renderClients() {
  $("#clientCards").innerHTML = state.clients.length ? state.clients
    .map(
      (item) => `
        <div class="client-card ${item.id === state.ui.selectedClientId ? "active" : ""}">
          <strong>${escapeHTML(item.name)}</strong>
          <span>${escapeHTML(item.email)}</span>
          <span>${escapeHTML(item.profile?.phone || "Geen telefoon")}${item.profile?.city ? ` | ${escapeHTML(item.profile.city)}` : ""}</span>
          <span>${item.profile?.package ? `Pakket: ${escapeHTML(clientPackageLabel(item))}` : "Geen pakket ingevuld"}</span>
          <span>${item.registered ? "Geregistreerd" : "Uitgenodigd, nog niet geregistreerd"}</span>
          <span>${escapeHTML(item.goal || "Geen doel ingevuld")}</span>
          <div class="card-actions">
            <button class="secondary-btn" data-select-client="${item.id}" type="button">Selecteer</button>
            <button class="primary-btn" data-edit-goals="${item.id}" type="button">Doelen bewerken</button>
            <button class="secondary-btn" data-resend-invite="${item.id}" type="button">Uitnodiging opnieuw versturen</button>
            <button class="danger-btn" data-delete-client="${item.id}" type="button">Client verwijderen</button>
          </div>
          <span class="save-feedback" data-save-feedback="invite-${item.id}"></span>
        </div>
      `
    )
    .join("") : `<div class="empty-state">Nog geen clienten gekoppeld. Voeg een lid toe via e-mail.</div>`;
}

function renderGoalForm() {
  const selected = client();
  const form = $("#goalForm");
  if (!form) return;
  form.style.display = isTrainer() && hasSelectedClient(selected) ? "block" : "none";
  if (!hasSelectedClient(selected)) return;
  $("#goalFormTitle").textContent = `Doelen bewerken: ${selected.name}`;
  $("#goalFormHint").textContent = "Kies hierboven een coachee en sla hier het plan, calorieen en trackerdoelen op.";
  form.elements.planSummary.value = selected.planSummary || "";
  form.elements.goal.value = selected.goal || "";
  const profile = selected.profile || defaultClientProfileData();
  if (form.elements.package) form.elements.package.innerHTML = packageOptions(profile.package || selected.package || "");
  Object.entries(profile).forEach(([key, value]) => {
    if (form.elements[key]) form.elements[key].value = value ?? "";
  });
  if (form.elements.startDate) form.elements.startDate.value = selected.startDate || "";
  Object.entries(selected.goals).forEach(([key, value]) => {
    if (form.elements[key]) form.elements[key].value = value ?? "";
  });
}

function trainingDayStats(selected, day) {
  const exercises = selected.trainingPlan.filter((item) => item.day === day && (isTrainer() || item.published !== false));
  const sets = exercises.reduce((sum, item) => sum + number(item.sets), 0);
  return { exercises: exercises.length, sets };
}

function renderTrainingDayTabs(selected, dates) {
  const activeDay = DAYS.includes(state.ui.trainingDay) ? state.ui.trainingDay : "Maandag";
  return DAYS.map((day, index) => {
    const stats = hasSelectedClient(selected) ? trainingDayStats(selected, day) : { sets: 0, exercises: 0 };
    return `
      <button class="training-day-tab ${day === activeDay ? "active" : ""}" data-training-day="${day}" type="button">
        <strong>${day}</strong>
        <span>${formatShortDate(dates[index].date)}</span>
        <small>${stats.sets} sets | ${stats.exercises} oefeningen</small>
      </button>
    `;
  }).join("");
}

function renderExerciseLibrary() {
  if (!isTrainer()) return;
  const list = $("#exerciseLibraryList");
  if (!list) return;
  const search = String(state.ui.exerciseSearch || "").toLowerCase();
  const filter = state.ui.exerciseFilter || "Alles";
  const library = fullExerciseLibrary();
  const filtered = library.filter((item) => {
    const haystack = `${item.name} ${item.group} ${item.equipment}`.toLowerCase();
    const matchesSearch = !search || haystack.includes(search);
    const matchesFilter = filter === "Alles" || item.group === filter || item.equipment === filter || (filter === "Ballen" && /ball/i.test(item.equipment));
    return matchesSearch && matchesFilter;
  });

  const searchInput = $("#exerciseSearch");
  const filterInput = $("#exerciseFilter");
  if (searchInput && document.activeElement !== searchInput) searchInput.value = state.ui.exerciseSearch || "";
  if (filterInput) filterInput.value = filter;
  $("#exerciseLibraryCount").textContent = `${library.length} oefeningen`;
  list.innerHTML = filtered.length
    ? filtered.map((item) => `
      <div class="exercise-library-item">
        ${renderExerciseImage(item, "exercise-library-photo")}
        <div>
          <strong>${escapeHTML(item.name)}</strong>
          <span>${escapeHTML(item.group)} | ${escapeHTML(item.equipment)}</span>
        </div>
        <button class="secondary-btn icon-only-btn" data-add-library-exercise="${escapeHTML(item.id)}" type="button">+</button>
      </div>
    `).join("")
    : `<div class="empty-state">Geen oefeningen gevonden. Voeg zelf een oefening toe met foto URL.</div>`;
}

function renderTrainingTarget(exercise, index, key, label, type = "text") {
  const value = exercise[key] ?? "";
  if (!isTrainer()) return `<span class="target-pill">${label}: ${escapeHTML(value || "-")}</span>`;
  return `
    <label class="mini-target">
      <span>${label}</span>
      <input data-training-plan="${index}:${key}" type="${type}" ${type === "number" ? 'min="0" step="0.5"' : ""} value="${escapeHTML(value)}" />
    </label>
  `;
}

function renderTraining() {
  const selected = client();
  const hasClient = hasSelectedClient(selected);
  const dates = weekDates(activeWeekStart());
  const activeDay = DAYS.includes(state.ui.trainingDay) ? state.ui.trainingDay : "Maandag";
  const activeIndex = DAYS.indexOf(activeDay);
  const form = $("#trainingForm");
  const libraryPanel = $("#exerciseLibraryPanel");
  const libraryForm = $("#exerciseLibraryForm");
  const formDay = $("#trainingFormDay");
  const copyPanel = $("#trainingCopyPanel");

  if (form) form.style.display = isTrainer() && hasClient ? "grid" : "none";
  if (libraryPanel) libraryPanel.style.display = isTrainer() && hasClient ? "grid" : "none";
  if (libraryForm) libraryForm.style.display = isTrainer() && hasClient ? "grid" : "none";
  if (copyPanel) copyPanel.style.display = isTrainer() && hasClient ? "flex" : "none";
  if (formDay) formDay.value = activeDay;

  $("#trainingDayTabs").innerHTML = renderTrainingDayTabs(selected, dates);

  if (!hasClient) {
    $("#trainingGoalStrip").innerHTML = "";
    $("#trainingDays").innerHTML = emptyTrackerState("Voeg eerst een client toe voordat je een trainingsschema beheert.");
    return;
  }

  const attendance = trainingAttendanceWeek(selected);
  attendance.forEach((item, index) => {
    item.date = dates[index].date;
  });
  $("#trainingGoalStrip").innerHTML = goalPills([
    ["Plan", selected.goal || "-"],
    ["Stappen", selected.goals.steps],
    ["Slaap", selected.goals.sleep, "u"]
  ]);

  const dayAttendance = attendance[activeIndex] || { status: "" };
  const exercises = selected.trainingPlan
    .map((exercise, index) => ({ ...exercise, index, source: exercise }))
    .filter((exercise) => exercise.day === activeDay && (isTrainer() || exercise.published !== false));

  $("#trainingDays").innerHTML = `
    <div class="training-day active-training-day">
      <div class="training-day-header">
        <div class="training-day-title">
          <strong>${activeDay}</strong>
          <span>${formatShortDate(dates[activeIndex].date)}</span>
        </div>
        <select data-training-attendance="${activeIndex}" aria-label="Aanwezigheid ${activeDay}">
          ${trainingAttendanceOptions(dayAttendance.status || "")}
        </select>
        <span class="save-feedback" data-save-feedback="training-${activeIndex}"></span>
      </div>
      <div class="exercise-row training-session-list">
        ${!isTrainer() ? `
          <div class="client-preview-card highlight client-training-advice">
            <div class="client-row">
              <div>
                <h2>Advies van trainer</h2>
                <p class="muted">${escapeHTML(selected.planSummary || "Focus op techniek, controle en eerlijk invullen wat je echt hebt gedaan.")}</p>
              </div>
              <span class="status ok">Nieuw</span>
            </div>
          </div>
        ` : ""}
        ${
          exercises.length
            ? exercises.map((exercise) => {
              const log = exerciseWeekLog(exercise.source);
              return `
                <div class="exercise-card training-exercise-card">
                  ${renderExerciseImage({ name: exercise.exercise, image: exercise.image || exerciseLibraryMatch(exercise.exercise)?.image }, "exercise-photo")}
                  <div class="exercise-card-main">
                    <div class="exercise-title-row">
                      <div>
                        <strong>${escapeHTML(exercise.exercise)}</strong>
                        <span>${escapeHTML(exercise.group || "Oefening")} ${exercise.equipment ? `| ${escapeHTML(exercise.equipment)}` : ""}</span>
                      </div>
                      ${isTrainer() ? `
                        <div class="schema-card-actions">
                          <span class="status ${exercise.published === false ? "" : "ok"}">${exercise.published === false ? "Concept" : "Zichtbaar voor lid"}</span>
                          ${exercise.published === false ? `<button class="primary-btn" data-publish-training="${exercise.index}" type="button">Beschikbaar stellen</button>` : ""}
                          <button class="danger-btn" data-remove-training="${exercise.index}" type="button">Verwijder</button>
                        </div>
                      ` : ""}
                    </div>
                    <div class="exercise-target-grid">
                      ${renderTrainingTarget(exercise, exercise.index, "sets", "Sets", "number")}
                      ${renderTrainingTarget(exercise, exercise.index, "reps", "Reps")}
                      ${renderTrainingTarget(exercise, exercise.index, "targetWeight", "Doel kg", "number")}
                      ${renderTrainingTarget(exercise, exercise.index, "rest", "Rust")}
                    </div>
                    <div class="exercise-meta">${escapeHTML(exercise.schemaName || "Trainingsschema")}${exercise.tempo ? ` | Tempo: ${escapeHTML(exercise.tempo)}` : ""}</div>
                    <div class="exercise-log">
                      <label>Gedane sets<input data-training-log-day="${activeIndex}" data-training-log="${exercise.index}:actualSets" type="number" min="0" value="${escapeHTML(log.actualSets ?? "")}" /></label>
                      <label>Gedane reps<input data-training-log-day="${activeIndex}" data-training-log="${exercise.index}:actualReps" value="${escapeHTML(log.actualReps ?? "")}" placeholder="bijv. 8/8/7/6" /></label>
                      <label>Gedaan gewicht<input data-training-log-day="${activeIndex}" data-training-log="${exercise.index}:actualWeight" type="number" min="0" step="0.5" value="${escapeHTML(log.actualWeight ?? "")}" placeholder="kg" /></label>
                      <label class="exercise-notes-field">Opmerkingen<textarea data-training-log-day="${activeIndex}" data-training-log="${exercise.index}:notes" placeholder="Bijv. zwaar, pijnvrij, techniek voelde goed">${escapeHTML(log.notes ?? "")}</textarea></label>
                    </div>
                  </div>
                </div>
              `;
            }).join("")
            : `<div class="empty-mini">Geen oefeningen op deze dag.</div>`
        }
      </div>
    </div>
  `;

  renderExerciseLibrary();
}

function renderTrainingLog() {
  const target = $("#trainingLogOverview");
  if (!target || !isTrainer()) return;
  const selected = client();
  if (!hasSelectedClient(selected)) {
    target.innerHTML = emptyTrackerState("Nog geen lid geselecteerd. Voeg eerst een lid toe om trainingslogs te bekijken.");
    return;
  }
  const dates = weekDates(activeWeekStart());
  const attendance = trainingAttendanceWeek(selected);
  const coachNote = coachWeekNote(selected);
  const logs = DAYS.map((day, dayIndex) => {
    const exercises = selected.trainingPlan
      .map((exercise, index) => ({ exercise, index, log: exerciseWeekLog(exercise) }))
      .filter(({ exercise }) => exercise.day === day);
    const filled = exercises.filter(({ log }) => log.actualSets || log.actualReps || log.actualWeight || log.notes).length;
    const totalSets = exercises.reduce((sum, { exercise }) => sum + number(exercise.sets), 0);
    const doneSets = exercises.reduce((sum, { log }) => sum + number(log.actualSets), 0);
    return {
      day,
      date: dates[dayIndex]?.date || "",
      attendance: attendance[dayIndex]?.status || "",
      exercises,
      filled,
      totalSets,
      doneSets
    };
  });
  const allExercises = logs.flatMap((item) => item.exercises);
  const loggedExercises = allExercises.filter(({ log }) => log.actualSets || log.actualReps || log.actualWeight || log.notes).length;
  const attendedDays = logs.filter((item) => item.attendance === "Geweest").length;
  const missedDays = logs.filter((item) => item.attendance === "Niet geweest").length;
  const doneSets = logs.reduce((sum, item) => sum + item.doneSets, 0);

  target.innerHTML = `
    <div class="tracker-overview-head training-log-head">
      <div>
        <p class="eyebrow">Trainingslog</p>
        <h1>${escapeHTML(selected.name)}</h1>
        <p class="muted">Hier zie je alleen wat het lid heeft ingevuld. Schema bouwen blijft apart in Schema builder.</p>
      </div>
      <div class="week-toolbar">
        <button class="secondary-btn" data-tracking-week="-1" type="button">Vorige week</button>
        <strong>${formatWeekRange(activeWeekStart())}</strong>
        <button class="secondary-btn" data-tracking-week="today" type="button">Deze week</button>
        <button class="secondary-btn" data-tracking-week="1" type="button">Volgende week</button>
      </div>
    </div>
    <div class="kpi-grid training-log-kpis">
      <div class="kpi"><span>Oefeningen gelogd</span><strong>${loggedExercises}/${allExercises.length}</strong><small>deze week</small></div>
      <div class="kpi"><span>Gedane sets</span><strong>${fmt(doneSets)}</strong><small>ingevuld door lid</small></div>
      <div class="kpi"><span>Geweest</span><strong>${attendedDays}</strong><small>trainingsdagen</small></div>
      <div class="kpi"><span>Niet geweest</span><strong>${missedDays}</strong><small>trainingsdagen</small></div>
    </div>
    <section class="panel training-next-note-panel">
      <div class="panel-head">
        <div>
          <p class="eyebrow">Volgende training</p>
          <h2>Notitie voor volgende training</h2>
        </div>
        <span class="save-feedback" data-save-feedback="next-training-note"></span>
      </div>
      <label class="field">
        <span>Coachnotitie</span>
        <textarea id="nextTrainingNote" rows="4" placeholder="Bijv. techniekpunt, gewicht verhogen, blessure checken of focus voor de volgende sessie.">${escapeHTML(coachNote.nextTraining || "")}</textarea>
      </label>
      <button class="primary-btn" data-save-next-training-note type="button">Notitie opslaan</button>
    </section>
    <div class="training-log-week">
      ${logs.map((dayLog) => `
        <section class="panel training-log-day">
          <div class="training-log-day-head">
            <div>
              <strong>${escapeHTML(dayLog.day)}</strong>
              <span>${formatShortDate(dayLog.date)}</span>
            </div>
            <span class="status ${dayLog.attendance === "Geweest" ? "ok" : dayLog.attendance === "Niet geweest" ? "bad" : ""}">${attendanceLabel(dayLog.attendance)}</span>
          </div>
          <div class="training-log-summary">
            <span>${dayLog.filled}/${dayLog.exercises.length} oefeningen ingevuld</span>
            <span>${fmt(dayLog.doneSets)} / ${fmt(dayLog.totalSets)} sets</span>
          </div>
          <div class="training-log-exercises">
            ${dayLog.exercises.length ? dayLog.exercises.map(({ exercise, log }) => `
              <article class="training-log-exercise ${log.actualSets || log.actualReps || log.actualWeight || log.notes ? "filled" : ""}">
                ${renderExerciseImage({ name: exercise.exercise, image: exercise.image || exerciseLibraryMatch(exercise.exercise)?.image }, "training-log-photo")}
                <div class="training-log-exercise-main">
                  <div class="training-log-title">
                    <strong>${escapeHTML(exercise.exercise)}</strong>
                    <span>${escapeHTML(exercise.group || "Oefening")} ${exercise.equipment ? `| ${escapeHTML(exercise.equipment)}` : ""}</span>
                  </div>
                  <div class="training-log-targets">
                    <span>Advies: ${trackerValue(exercise.sets)} sets</span>
                    <span>${trackerValue(exercise.reps)} reps</span>
                    <span>${exercise.targetWeight ? `${trackerValue(exercise.targetWeight)} kg` : "Geen doel kg"}</span>
                    <span>${escapeHTML(exercise.rest || "Rust -")}</span>
                  </div>
                  <div class="training-log-results">
                    <div><span>Gedane sets</span><strong>${trackerValue(log.actualSets)}</strong></div>
                    <div><span>Gedane reps</span><strong>${trackerValue(log.actualReps)}</strong></div>
                    <div><span>Gedaan gewicht</span><strong>${log.actualWeight ? `${trackerValue(log.actualWeight)} kg` : "-"}</strong></div>
                  </div>
                  ${log.notes ? `<p class="training-log-note">${escapeHTML(log.notes)}</p>` : `<p class="training-log-note muted">Geen opmerking ingevuld.</p>`}
                </div>
              </article>
            `).join("") : `<div class="empty-mini">Geen oefeningen gepland op deze dag.</div>`}
          </div>
        </section>
      `).join("")}
    </div>
  `;
}

function renderNutrition() {
  const selected = client();
  if (!hasSelectedClient(selected)) {
    $("#nutritionPlanForm").style.display = "none";
    $("#recipePanel").style.display = "none";
    $("#nutritionCopyPanel").style.display = "none";
    $("#macroCalculatorPanel").style.display = isTrainer() ? "block" : "none";
    $("#macroTotals").innerHTML = "";
    $("#foodLogTable").innerHTML = `<tr><td colspan="7">Nog geen trainerberekening.</td></tr>`;
    return;
  }
  $("#nutritionPlanForm").style.display = isTrainer() ? "block" : "none";
  $("#recipePanel").style.display = isTrainer() ? "block" : "none";
  $("#nutritionCopyPanel").style.display = isTrainer() ? "flex" : "none";
  $("#macroCalculatorPanel").style.display = isTrainer() ? "block" : "none";
  const trainerTotals = sumFoodEntries(state.trainerCalc);

  $("#macroTotals").innerHTML = [
    ["Kcal", fmt(trainerTotals.kcal), ""],
    ["Eiwit", fmt(trainerTotals.protein), ""],
    ["KH", fmt(trainerTotals.carbs), ""],
    ["Vet", fmt(trainerTotals.fat), ""]
  ]
    .map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong><span>trainer berekening</span></div>`)
    .join("");

  $("#foodLogTable").innerHTML =
    state.trainerCalc
      .map(
        (item, index) => `
          <tr>
            <td data-label="Product">${item.name}</td>
            <td data-label="Hoeveelheid">${fmt(item.amount ?? item.grams)}${item.unit || "g"}</td>
            <td data-label="Kcal">${fmt(item.kcal)}</td>
            <td data-label="Eiwit">${fmt(item.protein)}</td>
            <td data-label="KH">${fmt(item.carbs)}</td>
            <td data-label="Vet">${fmt(item.fat)}</td>
            <td data-label=""><button class="danger-btn" data-remove-calc="${index}" type="button">Verwijder</button></td>
          </tr>
        `
      )
      .join("") || `<tr><td colspan="7">Nog geen trainerberekening.</td></tr>`;

  const visibleNutritionCount = selected.nutritionPlan.filter((item) => isTrainer() || item.published !== false).length;
  $("#nutritionPlanList").innerHTML = visibleNutritionCount
    ? renderMealAccordion(selected, { checklist: false })
    : `<div class="empty-state">Nog geen voedingsschema.</div>`;

}

function progressWeekEntries(selected) {
  return weekArray(selected, "dailyWeightByWeek", "value", { waist: "", chest: "", armLeft: "", armRight: "", legLeft: "", legRight: "", note: "", photoFront: "", photoSide: "", photoBack: "", photoExtra: "" });
}

function sleepWeekEntries(selected) {
  return weekArray(selected, "sleepByWeek", "hours", { quality: "", bed: "", wake: "" });
}

function wellbeingWeekEntries(selected) {
  return weekArray(selected, "wellbeingByWeek", "energy", { stress: "", motivation: "", mood: "" });
}

function trackerValue(value, suffix = "") {
  return value === "" || value === undefined || value === null ? "-" : `${escapeHTML(value)}${suffix}`;
}

function trackerNumberOptions(selectedValue, max, step = 1, emptyLabel = "-") {
  const selected = String(selectedValue ?? "");
  const options = [`<option value="" ${selected === "" ? "selected" : ""}>${emptyLabel}</option>`];
  for (let value = 0; value <= max + 0.0001; value += step) {
    const normalized = Number(value.toFixed(2));
    const label = step < 1 && normalized % 1 !== 0 ? fmt(normalized, 1) : fmt(normalized, 0);
    const isSelected = selected !== "" && (String(normalized) === selected || Number(selected) === normalized);
    options.push(`<option value="${normalized}" ${isSelected ? "selected" : ""}>${label}</option>`);
  }
  return options.join("");
}

function trackerDayCard(day, date, value, detail = "", className = "") {
  return `
    <div class="tracker-week-day ${className}">
      <span>${escapeHTML(day)}</span>
      <strong>${trackerValue(value)}</strong>
      <small>${escapeHTML(detail || formatShortDate(date))}</small>
    </div>
  `;
}

function trackerDetailRow(label, entries, getter) {
  return `
    <div class="tracker-detail-row">
      <div>${escapeHTML(label)}</div>
      ${entries.map((item, index) => `<div>${escapeHTML(getter(item, index) || "-")}</div>`).join("")}
    </div>
  `;
}

function renderTrainerTrackerBlock(title, intro, pill, entries, valueGetter, detailGetter, extra = "") {
  const dates = weekDates(activeWeekStart());
  return `
    <section class="tracker-week-block">
      <div class="tracker-week-head">
        <div>
          <h2>${escapeHTML(title)}</h2>
          <p class="muted">${escapeHTML(intro)}</p>
        </div>
        <span class="status ok">${escapeHTML(pill)}</span>
      </div>
      <div class="tracker-week-days">
        ${entries.map((item, index) => trackerDayCard(item.day, dates[index].date, valueGetter(item, index), detailGetter(item, index), dates[index].date === todayISO() ? "today" : "")).join("")}
      </div>
      ${extra}
    </section>
  `;
}

function renderClientTrackerOverview(selected) {
  const dates = weekDates(activeWeekStart());
  const steps = weekArray(selected, "stepsByWeek", "value");
  const water = weekWaterEntries(selected);
  const sleep = sleepWeekEntries(selected);
  const wellbeing = wellbeingWeekEntries(selected);
  const progress = progressWeekEntries(selected);
  const activeDate = todayISO();
  const weekTodayIndex = dates.findIndex((item) => item.date === activeDate);
  const activeIndex = Math.max(0, Math.min(6, number(state.ui.trackerDayIndex, weekTodayIndex >= 0 ? weekTodayIndex : todayIndex())));
  const day = dates[activeIndex] || dates[0];
  const progressEntry = progress[activeIndex] || {};
  const sleepEntry = sleep[activeIndex] || {};
  const wellbeingEntry = wellbeing[activeIndex] || {};
  const waterEntry = water[activeIndex] || {};
  const stepEntry = steps[activeIndex] || {};

  return `
    <div class="tracker-overview-head">
      <div>
        <p class="eyebrow">Trackers</p>
        <h1>Alles per dag invullen</h1>
        <p class="muted">Kies de week bovenaan. Je trainer ziet dezelfde opgeslagen data terug.</p>
      </div>
      <div class="week-toolbar">
        <button class="secondary-btn" data-tracking-week="-1" type="button">Vorige week</button>
        <strong>${formatWeekRange(activeWeekStart())}</strong>
        <button class="secondary-btn" data-tracking-week="today" type="button">Deze week</button>
        <button class="secondary-btn" data-tracking-week="1" type="button">Volgende week</button>
      </div>
    </div>
    <div class="tracker-day-tabs" aria-label="Kies dag voor tracker invoer">
      ${dates.map((item, index) => `
        <button class="tracker-day-tab ${index === activeIndex ? "active" : ""} ${item.date === activeDate ? "today" : ""}" data-tracker-day-index="${index}" type="button">
          <strong>${escapeHTML(item.day)}</strong>
          <span>${formatShortDate(item.date)}</span>
        </button>
      `).join("")}
    </div>
    <div class="tracker-client-grid">
      <section class="tracker-input-card">
        <div class="tracker-card-head"><h2>Stappen</h2><span class="status">${formatShortDate(day.date)}</span></div>
        <label class="field"><span>Stappen vandaag</span><input data-step-index="${activeIndex}" type="number" min="0" value="${escapeHTML(stepEntry.value || "")}" placeholder="Bijv. 8420" /></label>
        <button class="primary-btn tracker-save-btn" data-save-steps-day="${activeIndex}" type="button">Stappen opslaan</button>
        <span class="save-feedback" data-save-feedback="steps-${activeIndex}"></span>
      </section>
      <section class="tracker-input-card">
        <div class="tracker-card-head"><h2>Water</h2><span class="status">${fmt(number(waterEntry.value), 2)}L</span></div>
        <label class="field"><span>Water vandaag</span><select data-water-day-input="${activeIndex}">${trackerNumberOptions(waterEntry.value, 6, 0.25)}</select></label>
        <div class="water-day-actions"><button class="secondary-btn" data-water-day="${activeIndex}:-0.25" type="button">-250 ml</button><button class="primary-btn" data-water-day="${activeIndex}:0.25" type="button">+250 ml</button><button class="primary-btn" data-water-day="${activeIndex}:0.5" type="button">+500 ml</button><button class="secondary-btn" data-water-day="${activeIndex}:reset" type="button">Reset</button></div>
        <button class="primary-btn tracker-save-btn" data-save-water-day="${activeIndex}" type="button">Water opslaan</button>
        <span class="save-feedback" data-save-feedback="water-${activeIndex}"></span>
      </section>
      <section class="tracker-input-card">
        <div class="tracker-card-head"><h2>Slaap</h2><span class="status">Cijfer ${trackerValue(sleepEntry.quality)}</span></div>
        <div class="form-grid compact">
          <label class="field"><span>Uren</span><select data-sleep-day="${activeIndex}" data-sleep="${activeIndex}:hours">${trackerNumberOptions(sleepEntry.hours, 15, 0.5)}</select></label>
          <label class="field"><span>Slaapcijfer 1-10</span><select data-sleep-day="${activeIndex}" data-sleep="${activeIndex}:quality">${trackerNumberOptions(sleepEntry.quality, 10, 1)}</select></label>
          <label class="field"><span>Naar bed</span><input data-sleep-day="${activeIndex}" data-sleep="${activeIndex}:bed" type="time" value="${escapeHTML(sleepEntry.bed || "")}" /></label>
          <label class="field"><span>Wakker</span><input data-sleep-day="${activeIndex}" data-sleep="${activeIndex}:wake" type="time" value="${escapeHTML(sleepEntry.wake || "")}" /></label>
        </div>
        <button class="primary-btn tracker-save-btn" data-save-sleep-day="${activeIndex}" type="button">Slaap opslaan</button>
        <span class="save-feedback" data-save-feedback="sleep-${activeIndex}"></span>
      </section>
      <section class="tracker-input-card">
        <div class="tracker-card-head"><h2>Welzijn</h2><span class="status">1 tot 10</span></div>
        <div class="form-grid compact">
          ${["energy:Energie", "stress:Stress", "motivation:Motivatie"].map((config) => {
            const [key, label] = config.split(":");
            return `<label class="field"><span>${label}</span><select data-wellbeing-day="${activeIndex}" data-wellbeing="${activeIndex}:${key}">${["", 1,2,3,4,5,6,7,8,9,10].map((value) => `<option value="${value}" ${String(value) === String(wellbeingEntry[key] || "") ? "selected" : ""}>${value || "-"}</option>`).join("")}</select></label>`;
          }).join("")}
          <label class="field"><span>Stemming</span><select data-wellbeing-day="${activeIndex}" data-wellbeing="${activeIndex}:mood">${["", "Goed", "Neutraal", "Laag"].map((value) => `<option value="${value}" ${value === (wellbeingEntry.mood || "") ? "selected" : ""}>${value || "-"}</option>`).join("")}</select></label>
        </div>
        <button class="primary-btn tracker-save-btn" data-save-wellbeing-day="${activeIndex}" type="button">Welzijn opslaan</button>
        <span class="save-feedback" data-save-feedback="wellbeing-${activeIndex}"></span>
      </section>
      <section class="tracker-input-card wide">
        <div class="tracker-card-head"><h2>Voortgang</h2><span class="status">${formatShortDate(day.date)}</span></div>
        <div class="form-grid compact">
          <label class="field"><span>Gewicht</span><input data-weight-index="${activeIndex}" type="number" step="0.1" min="0" value="${escapeHTML(progressEntry.value || "")}" placeholder="kg" /></label>
          <label class="field"><span>Taille</span><input data-progress-day="${activeIndex}" data-progress="${activeIndex}:waist" type="number" step="0.1" min="0" value="${escapeHTML(progressEntry.waist || "")}" placeholder="cm" /></label>
          <label class="field"><span>Borst</span><input data-progress-day="${activeIndex}" data-progress="${activeIndex}:chest" type="number" step="0.1" min="0" value="${escapeHTML(progressEntry.chest || "")}" placeholder="cm" /></label>
          <label class="field"><span>Arm links</span><input data-progress-day="${activeIndex}" data-progress="${activeIndex}:armLeft" type="number" step="0.1" min="0" value="${escapeHTML(progressEntry.armLeft || "")}" placeholder="cm" /></label>
          <label class="field"><span>Arm rechts</span><input data-progress-day="${activeIndex}" data-progress="${activeIndex}:armRight" type="number" step="0.1" min="0" value="${escapeHTML(progressEntry.armRight || "")}" placeholder="cm" /></label>
          <label class="field"><span>Been links</span><input data-progress-day="${activeIndex}" data-progress="${activeIndex}:legLeft" type="number" step="0.1" min="0" value="${escapeHTML(progressEntry.legLeft || "")}" placeholder="cm" /></label>
          <label class="field"><span>Been rechts</span><input data-progress-day="${activeIndex}" data-progress="${activeIndex}:legRight" type="number" step="0.1" min="0" value="${escapeHTML(progressEntry.legRight || "")}" placeholder="cm" /></label>
          <label class="field"><span>Opmerking</span><input data-progress-day="${activeIndex}" data-progress="${activeIndex}:note" value="${escapeHTML(progressEntry.note || "")}" placeholder="Bijv. energie goed" /></label>
        </div>
        <div class="progress-photo-grid">
          ${[
            ["photoFront", "Voorkant"],
            ["photoSide", "Zijkant"],
            ["photoBack", "Achterkant"],
            ["photoExtra", "Extra foto"]
          ].map(([key, label]) => `
            <label class="field photo-upload-field">
              <span>${label}</span>
              ${progressEntry[key] ? `<img class="progress-photo-preview" src="${escapeHTML(progressEntry[key])}" alt="${label}" />` : `<span class="photo-upload-empty">Nog geen foto</span>`}
              <input data-progress-file="${activeIndex}:${key}" type="file" accept="image/*" />
              <small>Tik om foto uit je galerij of bestanden te kiezen.</small>
            </label>
          `).join("")}
        </div>
        <button class="primary-btn tracker-save-btn" data-save-progress-day="${activeIndex}" type="button">Voortgang opslaan</button>
        <span class="save-feedback" data-save-feedback="progress-${activeIndex}"></span>
      </section>
    </div>
  `;
}

function renderTrainerTrackerOverview(selected) {
  const steps = weekArray(selected, "stepsByWeek", "value");
  const water = weekWaterEntries(selected);
  const sleep = sleepWeekEntries(selected);
  const wellbeing = wellbeingWeekEntries(selected);
  const progress = progressWeekEntries(selected);
  const stepAvg = average(steps.map((item) => item.value));
  const waterAvg = average(water.map((item) => item.value));
  const sleepHoursAvg = average(sleep.map((item) => item.hours));
  const sleepScoreAvg = average(sleep.map((item) => item.quality));
  const weightAvg = average(progress.map((item) => item.value));
  const missingDays = DAYS.filter((_, index) => !steps[index]?.value && !water[index]?.value && !sleep[index]?.hours && !wellbeing[index]?.energy && !progress[index]?.value).length;
  const photoCount = progress.reduce((sum, item) => sum + ["photoFront", "photoSide", "photoBack", "photoExtra"].filter((key) => item[key]).length, 0);

  return `
    <div class="tracker-overview-head">
      <div>
        <p class="eyebrow">Trackers</p>
        <h1>Volledige weekanalyse van ${escapeHTML(selected.name)}.</h1>
        <p class="muted">Alle lid-invoer staat los per onderdeel, maar wel in een overzicht voor jou als trainer.</p>
      </div>
      <div class="week-toolbar">
        <button class="secondary-btn" data-tracking-week="-1" type="button">Vorige week</button>
        <strong>${formatWeekRange(activeWeekStart())}</strong>
        <button class="secondary-btn" data-tracking-week="today" type="button">Deze week</button>
        <button class="secondary-btn" data-tracking-week="1" type="button">Volgende week</button>
      </div>
    </div>
    <div class="kpi-grid tracker-kpis">
      <div class="kpi"><span>Gem. stappen</span><strong>${fmt(stepAvg)}</strong><small>doel ${fmt(selected.goals.steps)}</small></div>
      <div class="kpi"><span>Gem. water</span><strong>${fmt(waterAvg, 1)}L</strong><small>doel ${fmt(selected.goals.water, 1)}L</small></div>
      <div class="kpi"><span>Gem. slaap</span><strong>${fmt(sleepHoursAvg, 1)}u</strong><small>cijfer ${fmt(sleepScoreAvg, 1)}/10</small></div>
      <div class="kpi"><span>Weekgewicht</span><strong>${fmt(weightAvg, 1)}kg</strong><small>${photoCount} foto's</small></div>
      <div class="kpi"><span>Missende dagen</span><strong>${missingDays}</strong><small>geen invoer</small></div>
    </div>
    <div class="tracker-week-stack">
      ${renderTrainerTrackerBlock("Stappen", "Zelf ingevuld door het lid per datum.", `${steps.filter((item) => item.value).length}/7 dagen`, steps, (item) => fmt(item.value), (item) => statusText(item.value, selected.goals.steps))}
      ${renderTrainerTrackerBlock("Water", "Los van stappen, met eigen dagdata.", `gem. ${fmt(waterAvg, 1)}L`, water, (item) => item.value ? `${fmt(item.value, 2)}L` : "", (item) => item.value ? `${fmt(number(item.value) / number(selected.goals.water) * 100, 0)}% van doel` : "nog leeg")}
      ${renderTrainerTrackerBlock("Slaap", "Uren, slaapcijfer, bedtijd en wakker worden.", `cijfer ${fmt(sleepScoreAvg, 1)}/10`, sleep, (item) => item.hours ? `${fmt(item.hours, 1)}u` : "", (item) => item.quality ? `slaapcijfer ${item.quality}/10` : "nog leeg", `
        <div class="tracker-detail-table">
          ${trackerDetailRow("Naar bed", sleep, (item) => item.bed)}
          ${trackerDetailRow("Wakker", sleep, (item) => item.wake)}
          ${trackerDetailRow("Slaapcijfer", sleep, (item) => item.quality ? `${item.quality}/10` : "")}
        </div>
      `)}
      ${renderTrainerTrackerBlock("Welzijn", "Energie, stress, motivatie en stemming.", `${wellbeing.filter((item) => item.energy || item.stress || item.motivation).length}/7 ingevuld`, wellbeing, (item) => {
        const avg = average([item.energy, item.motivation, number(item.stress) ? 10 - number(item.stress) : ""]);
        return avg ? `${fmt(avg, 1)}/10` : "";
      }, (item) => [item.mood, item.energy ? `energie ${item.energy}` : "", item.stress ? `stress ${item.stress}` : ""].filter(Boolean).join(" | "), `
        <div class="tracker-detail-table">
          ${trackerDetailRow("Energie", wellbeing, (item) => item.energy)}
          ${trackerDetailRow("Stress", wellbeing, (item) => item.stress)}
          ${trackerDetailRow("Motivatie", wellbeing, (item) => item.motivation)}
          ${trackerDetailRow("Stemming", wellbeing, (item) => item.mood)}
        </div>
      `)}
      ${renderTrainerTrackerBlock("Voortgang", "Gewicht, taille, borst, armen, benen en opmerkingen.", `weekgem. ${fmt(weightAvg, 1)}kg`, progress, (item) => item.value ? `${fmt(item.value, 1)}kg` : "", (item) => [item.waist ? `taille ${item.waist}` : "", item.note].filter(Boolean).join(" | "), `
        <div class="tracker-detail-table">
          ${trackerDetailRow("Taille", progress, (item) => item.waist)}
          ${trackerDetailRow("Borst", progress, (item) => item.chest)}
          ${trackerDetailRow("Arm L/R", progress, (item) => [item.armLeft, item.armRight].filter(Boolean).join("/"))}
          ${trackerDetailRow("Been L/R", progress, (item) => [item.legLeft, item.legRight].filter(Boolean).join("/"))}
          ${trackerDetailRow("Opmerking", progress, (item) => item.note)}
        </div>
      `)}
      ${renderTrainerTrackerBlock("Progressiefoto's", "Foto's die het lid bij voortgang toevoegt.", `${photoCount} foto's`, progress, (item) => {
        const count = ["photoFront", "photoSide", "photoBack", "photoExtra"].filter((key) => item[key]).length;
        return count ? `${count} foto` : "";
      }, (item) => [
        item.photoFront ? "voorkant" : "",
        item.photoSide ? "zijkant" : "",
        item.photoBack ? "achterkant" : "",
        item.photoExtra ? "extra" : ""
      ].filter(Boolean).join(", ") || "geen foto")}
      <section class="tracker-week-block">
        <div class="tracker-week-head">
          <div><h2>Coachnotities en acties</h2><p class="muted">Automatische aandachtspunten op basis van deze week.</p></div>
          <button class="primary-btn" type="button">Notitie opslaan</button>
        </div>
        <div class="tracker-action-grid">
          <div class="panel"><strong>Logs missen</strong><p class="muted">${missingDays ? `${missingDays} dag(en) missen vrijwel alle trackerdata.` : "Geen grote gaten in de week."}</p></div>
          <div class="panel"><strong>Slaap bewaken</strong><p class="muted">${sleepScoreAvg && sleepScoreAvg < 7 ? "Slaapcijfer zakt onder 7, training eventueel bijsturen." : "Slaapcijfer is stabiel genoeg."}</p></div>
          <label class="field"><span>Trainernotitie</span><textarea rows="4" placeholder="Bijv. donderdag navragen, waterdoel bijstellen, training lichter na lage slaap..."></textarea></label>
        </div>
      </section>
    </div>
  `;
}

function renderTrackersOverview() {
  const target = $("#trackerOverview");
  if (!target) return;
  const selected = client();
  if (!hasSelectedClient(selected)) {
    target.innerHTML = emptyTrackerState(isTrainer() ? "Nog geen client geselecteerd. Voeg eerst een client toe om trackerdata te bekijken." : "Er is nog geen client gekoppeld aan dit account.");
    return;
  }
  target.innerHTML = isTrainer() ? renderTrainerTrackerOverview(selected) : renderClientTrackerOverview(selected);
}

function renderSteps() {
  const selected = client();
  if (!hasSelectedClient(selected)) {
    $("#stepsGoalStrip").innerHTML = "";
    $("#stepsGrid").innerHTML = emptyTrackerState();
    return;
  }
  const steps = weekArray(selected, "stepsByWeek", "value");
  const dates = weekDates(activeWeekStart());
  steps.forEach((item, index) => {
    item.date = dates[index].date;
  });
  $("#stepsGoalStrip").innerHTML = goalPills([["Dagdoel stappen", selected.goals.steps]]);
  $("#stepsGrid").innerHTML = steps
    .map(
      (item, index) => `
        <div class="day-cell">
          <label>
            ${item.day}
            <small>${formatShortDate(dates[index].date)}</small>
            <input data-step-index="${index}" type="number" min="0" value="${item.value}" placeholder="Stappen" />
          </label>
          <span class="status ${statusClass(item.value, selected.goals.steps)}">${statusText(item.value, selected.goals.steps)}</span>
          <button class="primary-btn tracker-save-btn" data-save-steps-day="${index}" type="button">Opslaan</button>
          <span class="save-feedback" data-save-feedback="steps-${index}"></span>
        </div>
      `
    )
    .join("");
}

function renderProgress() {
  const selected = client();
  if (!hasSelectedClient(selected)) {
    $("#progressGoalStrip").innerHTML = "";
    $("#dailyWeightGrid").innerHTML = emptyTrackerState();
    $("#measurementTable").innerHTML = `<tr><td colspan="7">Voeg eerst een client toe.</td></tr>`;
    return;
  }
  const weightEntries = weekArray(selected, "dailyWeightByWeek", "value");
  const dates = weekDates(activeWeekStart());
  weightEntries.forEach((item, index) => {
    item.date = dates[index].date;
  });
  selected.dailyWeight = weightEntries;
  const avgWeight = average(weightEntries.map((item) => item.value));
  $("#progressGoalStrip").innerHTML = goalPills([["Doelgewicht", selected.goals.targetWeight, "kg"], ["Weekgemiddelde", avgWeight, "kg"]]);
  $("#dailyWeightGrid").innerHTML =
    weightEntries
      .map(
        (item, index) => `
          <div class="day-cell">
            <strong>${item.day}</strong>
            <small>${formatShortDate(dates[index].date)}</small>
            <label>
              Gewicht
              <input data-weight-index="${index}" type="number" step="0.1" min="0" value="${item.value}" placeholder="kg" />
            </label>
            <button class="primary-btn tracker-save-btn" data-save-progress-day="${index}" type="button">Opslaan</button>
            <span class="save-feedback" data-save-feedback="progress-${index}"></span>
          </div>
        `
      )
      .join("") + `<div class="day-cell"><span>Gemiddelde</span><strong>${fmt(avgWeight, 1)} kg</strong></div>`;

  $("#measurementTable").innerHTML =
    selected.measurements
      .map((item, index, all) => {
        const prev = all[index - 1];
        const diff = prev ? number(item.weight) - number(prev.weight) : 0;
        return `
          <tr>
            <td data-label="Week">${item.week}</td>
            <td data-label="Gewicht">${fmt(item.weight, 1)}</td>
            <td data-label="Taille">${fmt(item.waist, 1)}</td>
            <td data-label="Borst">${fmt(item.chest, 1)}</td>
            <td data-label="Arm">${fmt(item.arm, 1)}</td>
            <td data-label="Been">${fmt(item.leg, 1)}</td>
            <td data-label="Verschil">${index === 0 ? "0.0" : fmt(diff, 1)}</td>
          </tr>
        `;
      })
      .join("") || `<tr><td colspan="7">Nog geen metingen.</td></tr>`;
}

function renderWellbeing() {
  const selected = client();
  if (!hasSelectedClient(selected)) {
    $("#wellbeingGoalStrip").innerHTML = "";
    $("#wellbeingGrid").innerHTML = emptyTrackerState();
    return;
  }
  const wellbeing = weekArray(selected, "wellbeingByWeek", "energy", { stress: "", motivation: "", mood: "" });
  const dates = weekDates(activeWeekStart());
  wellbeing.forEach((item, index) => {
    item.date = dates[index].date;
  });
  $("#wellbeingGoalStrip").innerHTML = goalPills([["Doel welzijn", selected.goals.wellbeing]]);
  $("#wellbeingGrid").innerHTML = wellbeing
    .map((item, index) => {
      const score = [item.energy, item.motivation, number(item.stress) ? 10 - number(item.stress) : ""];
      const avg = average(score);
      return `
        <div class="day-cell">
          <strong>${item.day}</strong>
          <small>${formatShortDate(dates[index].date)}</small>
          <label>Energie<input data-wellbeing-day="${index}" data-wellbeing="${index}:energy" type="number" min="1" max="10" value="${item.energy}" /></label>
          <label>Stress<input data-wellbeing-day="${index}" data-wellbeing="${index}:stress" type="number" min="1" max="10" value="${item.stress}" /></label>
          <label>Motivatie<input data-wellbeing-day="${index}" data-wellbeing="${index}:motivation" type="number" min="1" max="10" value="${item.motivation}" /></label>
          <label>Stemming
            <select data-wellbeing-day="${index}" data-wellbeing="${index}:mood">
              ${["", "Goed", "Neutraal", "Laag"].map((value) => `<option value="${value}" ${value === item.mood ? "selected" : ""}>${value || "-"}</option>`).join("")}
            </select>
          </label>
          <span class="status ${statusClass(avg, selected.goals.wellbeing)}">Gem. ${fmt(avg, 1)}</span>
          <button class="primary-btn tracker-save-btn" data-save-wellbeing-day="${index}" type="button">Opslaan</button>
          <span class="save-feedback" data-save-feedback="wellbeing-${index}"></span>
        </div>
      `;
    })
    .join("");
}

function renderSleep() {
  const selected = client();
  if (!hasSelectedClient(selected)) {
    $("#sleepGoalStrip").innerHTML = "";
    $("#sleepGrid").innerHTML = emptyTrackerState();
    return;
  }
  const sleep = weekArray(selected, "sleepByWeek", "hours", { quality: "", bed: "", wake: "" });
  const dates = weekDates(activeWeekStart());
  sleep.forEach((item, index) => {
    item.date = dates[index].date;
  });
  $("#sleepGoalStrip").innerHTML = goalPills([["Doel slaap", selected.goals.sleep, "u"]]);
  $("#sleepGrid").innerHTML = sleep
    .map((item, index) => {
      const recovery = item.hours && item.quality ? number(item.hours) / selected.goals.sleep * 0.6 + number(item.quality) / 10 * 0.4 : "";
      return `
        <div class="day-cell">
          <strong>${item.day}</strong>
          <small>${formatShortDate(dates[index].date)}</small>
          <label>Uren<select data-sleep-day="${index}" data-sleep="${index}:hours">${trackerNumberOptions(item.hours, 15, 0.5)}</select></label>
          <label>Kwaliteit<select data-sleep-day="${index}" data-sleep="${index}:quality">${trackerNumberOptions(item.quality, 10, 1)}</select></label>
          <label>Naar bed<input data-sleep-day="${index}" data-sleep="${index}:bed" type="time" value="${item.bed}" /></label>
          <label>Wakker<input data-sleep-day="${index}" data-sleep="${index}:wake" type="time" value="${item.wake}" /></label>
          <span class="status ${statusClass(recovery, 0.85)}">Herstel ${fmt(recovery * 100, 0)}%</span>
          <button class="primary-btn tracker-save-btn" data-save-sleep-day="${index}" type="button">Opslaan</button>
          <span class="save-feedback" data-save-feedback="sleep-${index}"></span>
        </div>
      `;
    })
    .join("");
}

function renderWater() {
  const selected = client();
  if (!hasSelectedClient(selected)) {
    $("#waterGoalStrip").innerHTML = "";
    $("#waterDisplay").innerHTML = "";
    $("#waterDayGrid").innerHTML = emptyTrackerState();
    return;
  }
  const waterEntries = weekWaterEntries(selected);
  const dates = weekDates(activeWeekStart());
  waterEntries.forEach((item, index) => {
    item.date = dates[index].date;
  });
  const water = weekWater(selected);
  const weekTarget = number(selected.goals.water) * 7;
  const pct = weekTarget ? Math.min(100, water / weekTarget * 100) : 0;
  $("#waterGoalStrip").innerHTML = goalPills([["Dagdoel water", selected.goals.water, "L"], ["Weekdoel water", weekTarget, "L"]]);
  $("#waterDisplay").innerHTML = `<div><strong>${fmt(water, 2)}L</strong><span>${fmt(pct)}% van ${fmt(weekTarget, 1)}L deze week</span></div>`;
  $("#waterDayGrid").innerHTML = waterEntries
    .map((item, index) => `
      <div class="water-day-card">
        <strong>${item.day}</strong>
        <small>${formatShortDate(dates[index].date)}</small>
        <label>
          Liters
          <select data-water-day-input="${index}">${trackerNumberOptions(item.value, 6, 0.25)}</select>
        </label>
        <span>${fmt(number(item.value), 2)}L / ${fmt(selected.goals.water, 1)}L</span>
        <div class="water-day-actions">
          <button class="secondary-btn" data-water-day="${index}:-0.25" type="button">-250 ml</button>
          <button class="primary-btn" data-water-day="${index}:0.25" type="button">+250 ml</button>
          <button class="primary-btn" data-water-day="${index}:0.5" type="button">+500 ml</button>
          <button class="secondary-btn" data-water-day="${index}:reset" type="button">Reset</button>
        </div>
        <button class="primary-btn tracker-save-btn" data-save-water-day="${index}" type="button">Opslaan</button>
        <span class="save-feedback" data-save-feedback="water-${index}"></span>
      </div>
    `)
    .join("");
}

function renderPreviousAppointments(selected) {
  const block = $("#previousAppointmentsBlock");
  const list = $("#previousAppointmentsList");
  if (!block || !list) return;
  const today = todayISO();
  const items = isTrainer()
    ? allAppointments()
    : (hasSelectedClient(selected) ? selected.appointments.map((appt) => ({ ...appt, source: appt, clientName: selected.name, clientId: selected.id })) : []);
  const previous = items
    .filter((item) => item.date && item.date < today)
    .sort((a, b) => `${b.date} ${b.time || ""}`.localeCompare(`${a.date} ${a.time || ""}`));
  list.innerHTML = previous.length
    ? previous.map((item) => `
        <div class="history-item">
          <strong>${item.date} ${item.time || ""} - ${item.type || "Afspraak"}</strong>
          <span>${item.clientName || ""}${appointmentAmount(item.source) ? ` | ${currency(appointmentAmount(item.source))}` : ""}</span>
        </div>
      `).join("")
    : `<div class="empty-state">Geen vorige afspraken.</div>`;
}

function normalizeAgendaTime(value) {
  const match = String(value || "").match(/^(\d{1,2}):(\d{2})/);
  if (!match) return "no-time";
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

function safeCssColor(value, fallback = "#c89312") {
  const color = String(value || "").trim();
  return /^#[0-9a-f]{6}$/i.test(color) ? color : fallback;
}

function agendaTimeSlots(items) {
  const slots = new Set();
  for (let hour = 8; hour <= 20; hour += 2) {
    slots.add(`${String(hour).padStart(2, "0")}:00`);
  }
  items.forEach((item) => slots.add(normalizeAgendaTime(item.time)));
  return [...slots].sort((a, b) => {
    if (a === "no-time") return 1;
    if (b === "no-time") return -1;
    return a.localeCompare(b);
  });
}

function renderAgendaStats(appointments) {
  const target = $("#agendaStats");
  if (!target) return;
  if (!isTrainer()) {
    target.innerHTML = "";
    return;
  }
  const revenue = appointments.reduce((sum, item) => sum + number(appointmentAmount(item.source || item), 0), 0);
  const paid = appointments
    .filter((item) => (item.source?.paymentStatus || item.paymentStatus) === "paid")
    .reduce((sum, item) => sum + number(appointmentAmount(item.source || item), 0), 0);
  const clients = new Set(appointments.map((item) => item.clientId).filter(Boolean)).size;
  const open = Math.max(0, revenue - paid);
  target.innerHTML = `
    <div class="agenda-stat-card">
      <span>Afspraken deze week</span>
      <strong>${appointments.length}</strong>
    </div>
    <div class="agenda-stat-card">
      <span>Clienten gepland</span>
      <strong>${clients}</strong>
    </div>
    <div class="agenda-stat-card">
      <span>Weekomzet</span>
      <strong>${currency(revenue)}</strong>
    </div>
    <div class="agenda-stat-card">
      <span>Openstaand</span>
      <strong>${currency(open)}</strong>
    </div>
  `;
}

function renderAgendaAppointment(item) {
  const apptType = appointmentTypeById(item.source?.appointmentTypeId || item.appointmentTypeId);
  const color = safeCssColor(apptType?.color || item.source?.color);
  const duration = item.source?.duration || apptType?.duration || "";
  const location = item.source?.location || apptType?.location || "";
  const amount = appointmentAmount(item.source || item);
  const paymentStatus = (item.source?.paymentStatus || item.paymentStatus) === "paid" ? "Betaald" : "Niet betaald";
  const title = apptType?.name || item.type || "Afspraak";
  const note = item.type && apptType?.name && item.type !== apptType.name ? item.type : "";
  return `
    <div class="agenda-event" style="--event-color:${color}">
      <div class="agenda-event-top">
        <span class="agenda-event-time">${escapeHTML(item.time || "--:--")}</span>
        <span class="agenda-event-chip">${escapeHTML(title)}</span>
      </div>
      <strong>${escapeHTML(item.clientName || "Client")}</strong>
      <small>${[duration ? `${duration} min` : "", location, amount ? `${currency(amount)} - ${paymentStatus}` : "", note].filter(Boolean).map(escapeHTML).join(" | ")}</small>
      <div class="agenda-event-actions">
        <button class="secondary-btn" data-notify="${escapeHTML(item.clientId)}:${escapeHTML(item.id)}" type="button">Melding</button>
        <button class="secondary-btn" data-edit-appointment="${escapeHTML(item.clientId)}:${escapeHTML(item.id)}" type="button">Bewerken</button>
        <button class="danger-btn" data-delete-appointment="${escapeHTML(item.clientId)}:${escapeHTML(item.id)}" type="button">Verwijderen</button>
      </div>
    </div>
  `;
}

function renderAppointmentTypes() {
  const manager = $("#appointmentTypeManager");
  const list = $("#appointmentTypeList");
  if (!manager || !list) return;
  manager.style.display = isTrainer() ? "block" : "none";
  if (!isTrainer()) return;
  list.innerHTML = appointmentTypes()
    .map((type) => {
      const color = safeCssColor(type.color);
      return `
        <button class="appointment-type-row appointment-type-card" data-plan-appointment-type="${escapeHTML(type.id)}" style="--type-color:${color}" type="button">
          <div class="appointment-type-summary">
            <span class="type-swatch" style="background:${color}"></span>
            <div>
              <strong>${escapeHTML(type.name || "Afspraaksoort")}</strong>
              <small>${[type.category, type.location, type.duration ? `${type.duration} min` : "", type.price !== "" && type.price !== undefined ? currency(type.price) : ""].filter(Boolean).map(escapeHTML).join(" | ")}</small>
            </div>
          </div>
        </button>
      `;
    })
    .join("") || `<div class="empty-state">Nog geen afspraaksoorten.</div>`;
}

function renderAgendaQuickTypes() {
  const target = $("#agendaQuickTypes");
  if (!target) return;
  if (!isTrainer()) {
    target.innerHTML = "";
    target.style.display = "none";
    return;
  }
  const types = appointmentTypes();
  target.style.display = "grid";
  target.innerHTML = `
    <div class="agenda-quick-head">
      <div>
        <p class="eyebrow">Afspraaksoorten</p>
        <h2>Kies en plan direct in</h2>
      </div>
      <button class="secondary-btn" data-action="open-settings-appointment-types" type="button">Nieuwe afspraaksoort</button>
    </div>
    <div class="agenda-type-chip-row">
      ${types.length ? types.map((type) => {
        const color = safeCssColor(type.color);
        const meta = [
          type.duration ? `${type.duration} min` : "",
          type.price !== "" && type.price !== undefined ? currency(type.price) : "",
          type.location || ""
        ].filter(Boolean).join(" | ");
        return `
          <button class="agenda-type-chip" data-plan-appointment-type="${escapeHTML(type.id)}" style="--type-color:${color}" type="button">
            <span class="type-swatch" style="background:${color}"></span>
            <strong>${escapeHTML(type.name || "Afspraaksoort")}</strong>
            <small>${escapeHTML(meta || "Klik om in te plannen")}</small>
          </button>
        `;
      }).join("") : `<div class="empty-mini">Nog geen afspraaksoorten. Maak de eerste aan via Instellingen.</div>`}
    </div>
  `;
}

function renderAgendaTable(days, appointments) {
  const slots = agendaTimeSlots(appointments);
  return `
    <div class="agenda-board-wrap">
      <div class="agenda-board">
        <div class="agenda-board-head">
          <div class="agenda-time-corner">Tijd</div>
          ${days.map(({ day, date }) => `
            <div class="agenda-day-head">
              <div>
                <span>${day}</span>
                <small>${formatShortDate(date)}</small>
              </div>
              <button class="secondary-btn calendar-add" data-set-appointment-date="${date}" type="button">+</button>
            </div>
          `).join("")}
        </div>
        <div class="agenda-board-body">
          ${slots.map((slot) => `
            <div class="agenda-time-cell">${slot === "no-time" ? "Zonder tijd" : slot}</div>
            ${days.map(({ date }) => {
              const items = appointments
                .filter((item) => item.date === date && normalizeAgendaTime(item.time) === slot)
                .sort((a, b) => String(a.time || "").localeCompare(String(b.time || "")));
              return `
                <div class="agenda-slot ${items.length ? "has-events" : ""}" data-calendar-date="${date}" data-calendar-time="${slot}">
                  <button class="agenda-slot-add" data-set-appointment-date="${date}" data-set-appointment-time="${slot}" type="button">+</button>
                  ${items.map(renderAgendaAppointment).join("")}
                </div>
              `;
            }).join("")}
          `).join("")}
        </div>
      </div>
    </div>
  `;
}

function renderAgenda() {
  const selected = client();
  const calendar = $("#weekCalendar");
  $("#appointmentForm").style.display = isTrainer() && state.clients.length ? "block" : "none";
  renderAppointmentTypes();
  renderAgendaQuickTypes();
  $("#calendarControls").style.display = isTrainer() ? "flex" : "none";
  $("#agendaPanelTitle").textContent = isTrainer() ? "Weekagenda" : "Mijn afspraken";
  renderPreviousAppointments(selected);

  if (!isTrainer()) {
    const appointments = selected.appointments
      .filter((item) => !item.date || item.date >= todayISO())
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    renderAgendaStats([]);
    calendar.className = "client-appointments";
    calendar.innerHTML = appointments.length
      ? appointments.map((item) => {
        const apptType = appointmentTypeById(item.appointmentTypeId);
        return `
        <div class="client-appointment-card">
          <span class="client-appointment-date">${formatLongDutchDate(item.date)} om ${item.time || "--:--"}</span>
          <strong>${escapeHTML(apptType?.name || item.type || "Afspraak")}</strong>
          <span>${[item.location || apptType?.location || "", item.duration ? `${item.duration} min` : ""].filter(Boolean).map(escapeHTML).join(" | ")}</span>
        </div>
      `;
      }).join("")
      : `<div class="empty-state">Er staan nog geen afspraken ingepland.</div>`;
    return;
  }

  calendar.className = "agenda-table-view trainer-calendar";
  const weekStart = state.ui.calendarWeekStart;
  const days = weekDates(weekStart);
  const weekEnd = days[6].date;
  $("#calendarWeekLabel").textContent = `${formatShortDate(weekStart)} - ${formatShortDate(weekEnd)}`;
  if (!state.clients.length) {
    calendar.className = "client-appointments";
    calendar.innerHTML = emptyTrackerState("Nog geen clienten gekoppeld. Voeg eerst een client toe om afspraken te plannen.");
    renderAgendaStats([]);
    return;
  }
  const dateInput = $("#appointmentForm").elements.date;
  if (!dateInput.value || dateInput.value < weekStart || dateInput.value > weekEnd) {
    dateInput.value = weekStart;
  }
  const all = state.clients.flatMap((item) => item.appointments.map((appt) => ({ ...appt, clientName: item.name, clientId: item.id })));
  const weekAppointments = all
    .filter((item) => item.date >= weekStart && item.date <= weekEnd)
    .filter((item) => !item.date || item.date >= todayISO())
    .sort((a, b) => `${a.date || ""} ${a.time || ""}`.localeCompare(`${b.date || ""} ${b.time || ""}`));
  renderAgendaStats(weekAppointments);
  calendar.innerHTML = renderAgendaTable(days, weekAppointments);
}

function renderFinance() {
  if (!isTrainer()) return;
  const adminChanged = ensureAppointmentAdminItems();
  if (adminChanged) saveState();
  const rates = financeRates();
  const activeTab = state.ui.financeTab || "overview";
  const monthFilter = state.ui.financeMonth || "";
  const clientFilter = state.ui.financeClientId || "";
  const monthInput = $("#financeMonthFilter");
  if (monthInput) monthInput.value = monthFilter;
  const clientFilterSelect = $("#financeClientFilter");
  if (clientFilterSelect) clientFilterSelect.value = clientFilter;

  $("#financeTabs").innerHTML = FINANCE_TABS
    .map(([id, label]) => `<button class="seg-btn ${id === activeTab ? "active" : ""}" data-finance-tab="${id}" type="button">${label}</button>`)
    .join("");
  document.querySelectorAll("[data-finance-panel]").forEach((panel) => {
    panel.classList.toggle("active", panel.dataset.financePanel === activeTab);
  });

  const matchesFinanceFilters = (item) => {
    const itemMonth = monthKey(item.date || item.dueDate || "");
    const monthOk = !monthFilter || itemMonth === monthFilter;
    const clientOk = !clientFilter || item.clientId === clientFilter;
    return monthOk && clientOk;
  };
  const appointments = allAppointments()
    .filter(matchesFinanceFilters)
    .sort((a, b) => `${b.date || ""} ${b.time || ""}`.localeCompare(`${a.date || ""} ${a.time || ""}`));
  const totalRevenue = appointments.reduce((sum, item) => sum + appointmentAmount(item.source), 0);
  const paidRevenue = appointments
    .filter((item) => paymentStatus(item.source) === "paid")
    .reduce((sum, item) => sum + appointmentAmount(item.source), 0);
  const unpaidRevenue = appointments
    .filter((item) => paymentStatus(item.source) !== "paid")
    .reduce((sum, item) => sum + appointmentAmount(item.source), 0);
  const monthRevenue = appointments
    .filter((item) => monthFilter && monthKey(item.date) === monthFilter)
    .reduce((sum, item) => sum + appointmentAmount(item.source), 0);

  $("#financeRatesList").innerHTML = rates
    .map((rate) => `
      <div class="rate-row">
        <input data-rate-name="${rate.id}" value="${rate.name}" />
        <input data-rate-amount="${rate.id}" type="number" min="0" step="0.01" value="${rate.amount}" />
        <button class="secondary-btn" data-save-rate="${rate.id}" type="button">Opslaan</button>
      </div>
    `)
    .join("");

  $("#financeKpis").innerHTML = [
    ["Omzet", currency(totalRevenue), monthFilter ? monthLabel(monthFilter) : "alle maanden"],
    ["Betaald", currency(paidRevenue), "afspraken op betaald"],
    ["Niet betaald", currency(unpaidRevenue), "nog openstaand"],
    ["Maandtotaal", currency(monthFilter ? monthRevenue : totalRevenue), monthFilter ? "geselecteerde maand" : "alle afspraken"]
  ]
    .map(([label, value, sub]) => `<div class="kpi"><span>${label}</span><strong>${value}</strong><small>${sub}</small></div>`)
    .join("");

  $("#financeAppointmentTable").innerHTML = appointments.length
    ? appointments.map((item) => `
        <tr>
          <td data-label="Datum">${item.date || "-"} ${item.time || ""}</td>
          <td data-label="Client">${item.clientName}</td>
          <td data-label="Afspraak">${item.type || "Afspraak"}</td>
          <td data-label="Tarief">
            <select data-finance-rate="${item.clientId}:${item.id}">
              <option value="">Geen tarief</option>
              ${rateOptions(item.source.rateId || "")}
            </select>
          </td>
          <td data-label="Bedrag"><input data-finance-amount="${item.clientId}:${item.id}" type="number" min="0" step="0.01" value="${appointmentAmount(item.source) || ""}" /></td>
          <td data-label="Status">
            <select data-finance-payment="${item.clientId}:${item.id}">
              ${paymentStatusOptions(paymentStatus(item.source))}
            </select>
          </td>
          <td data-label="Omzet"><strong>${currency(appointmentAmount(item.source))}</strong><small class="finance-status-line">${paymentStatusLabel(paymentStatus(item.source))}</small></td>
          <td data-label=""><button class="primary-btn" data-save-finance="${item.clientId}:${item.id}" type="button">Opslaan</button></td>
        </tr>
      `).join("")
    : `<tr><td colspan="8">Nog geen afspraken voor deze selectie.</td></tr>`;

  const byClient = new Map();
  appointments.forEach((item) => {
    const current = byClient.get(item.clientName) || { total: 0, paid: 0, unpaid: 0 };
    const amount = appointmentAmount(item.source);
    current.total += amount;
    if (paymentStatus(item.source) === "paid") current.paid += amount;
    else current.unpaid += amount;
    byClient.set(item.clientName, current);
  });
  $("#financeClientTable").innerHTML = [...byClient.entries()]
    .sort((a, b) => b[1].total - a[1].total)
    .map(([name, totals]) => `<tr><td data-label="Client">${name}</td><td data-label="Omzet">${currency(totals.total)}</td><td data-label="Betaald">${currency(totals.paid)}</td><td data-label="Niet betaald">${currency(totals.unpaid)}</td></tr>`)
    .join("") || `<tr><td colspan="4">Nog geen omzet voor deze selectie.</td></tr>`;

  const byMonth = new Map();
  allAppointments()
    .filter((item) => !clientFilter || item.clientId === clientFilter)
    .forEach((item) => {
    const key = monthKey(item.date);
    const current = byMonth.get(key) || { total: 0, paid: 0 };
    const amount = appointmentAmount(item.source);
    current.total += amount;
    if (paymentStatus(item.source) === "paid") current.paid += amount;
    byMonth.set(key, current);
  });
  $("#financeMonthTable").innerHTML = [...byMonth.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, totals]) => `<tr><td data-label="Maand">${monthLabel(key)}</td><td data-label="Omzet">${currency(totals.total)}</td><td data-label="Betaald">${currency(totals.paid)}</td></tr>`)
    .join("") || `<tr><td colspan="3">Nog geen omzet.</td></tr>`;

}

function renderAdministration() {
  if (!isTrainer()) return;
  const adminChanged = ensureAppointmentAdminItems();
  if (adminChanged) saveState();
  const adminItems = financeAdminItems();
  const monthFilter = state.ui.financeMonth || "";
  const clientFilter = state.ui.financeClientId || "";
  const monthInput = $("#adminMonthFilter");
  if (monthInput) monthInput.value = monthFilter;
  const clientFilterSelect = $("#adminClientFilter");
  if (clientFilterSelect) clientFilterSelect.value = clientFilter;
  const matchesAdminFilters = (item) => {
    const itemMonth = monthKey(item.date || item.dueDate || "");
    const monthOk = !monthFilter || itemMonth === monthFilter;
    const clientOk = !clientFilter || item.clientId === clientFilter;
    return monthOk && clientOk;
  };
  const filteredAdminItems = adminItems
    .filter(matchesAdminFilters)
    .sort((a, b) => `${b.dueDate || b.date || ""}`.localeCompare(`${a.dueDate || a.date || ""}`));
  const invoiceItems = filteredAdminItems.filter((item) => item.type === "invoice");
  const openItems = filteredAdminItems.filter((item) => item.status !== "paid");
  const paidItems = filteredAdminItems.filter((item) => item.status === "paid");
  const expenses = filteredAdminItems
    .filter((item) => item.type === "expense")
    .reduce((sum, item) => sum + number(item.amount), 0);
  $("#adminKpis").innerHTML = [
    ["Open acties", openItems.length, "nog te verwerken"],
    ["Betaald", paidItems.length, "afgeronde items"],
    ["Facturen", invoiceItems.length, "downloadbaar"],
    ["Kosten", currency(expenses), "bonnen en uitgaven"]
  ]
    .map(([label, value, sub]) => `<div class="kpi"><span>${label}</span><strong>${value}</strong><small>${sub}</small></div>`)
    .join("");

  $("#financeAdminList").innerHTML = filteredAdminItems.length
    ? filteredAdminItems.map((item) => `
        <div class="finance-card admin-card">
          <div>
            ${item.appointmentSequence ? `<span class="appointment-sequence-badge">Afspraak ${escapeHTML(item.appointmentSequence)} van ${escapeHTML(monthLabel(item.appointmentMonth || monthKey(item.date || "")))}</span>` : ""}
            <strong>${escapeHTML(item.description)}</strong>
            <span>${adminTypeLabel(item.type)}${item.clientId ? ` | ${escapeHTML(clientNameById(item.clientId))}` : ""}${item.date ? ` | ${escapeHTML(item.date)}` : ""}${item.dueDate ? ` | vervalt ${escapeHTML(item.dueDate)}` : ""}</span>
            <small>${currency(item.amount || 0)}</small>
          </div>
          <div class="finance-card-actions">
            <select data-admin-status="${item.id}">
              ${paymentStatusOptions(item.status)}
            </select>
            <button class="secondary-btn" data-save-admin="${item.id}" type="button">Opslaan</button>
            <button class="danger-btn" data-remove-admin="${item.id}" type="button">Verwijderen</button>
          </div>
        </div>
      `).join("")
    : `<div class="empty-mini">Nog geen administratie voor deze selectie.</div>`;

  $("#financeInvoiceList").innerHTML = invoiceItems.length
    ? invoiceItems.map((item) => `
        <div class="finance-card invoice-card premium-invoice-card">
          <div>
            <span class="eyebrow">${paymentStatusLabel(item.status)}</span>
            ${item.appointmentSequence ? `<span class="appointment-sequence-badge">Afspraak ${escapeHTML(item.appointmentSequence)} van ${escapeHTML(monthLabel(item.appointmentMonth || monthKey(item.date || "")))}</span>` : ""}
            <strong>${escapeHTML(invoiceNumber(item))}</strong>
            <span>${item.clientId ? escapeHTML(clientNameById(item.clientId)) : "Geen lid gekoppeld"}</span>
            <span class="muted">Pakket: ${escapeHTML(item.clientId ? clientPackageLabel(state.clients.find((clientItem) => clientItem.id === item.clientId)) : "Geen pakket gekozen")}</span>
            <div class="invoice-edit-grid">
              <label class="field"><span>Omschrijving</span><input data-invoice-description="${item.id}" value="${escapeHTML(item.description || "")}" /></label>
              <label class="field"><span>Bedrag</span><input data-invoice-amount="${item.id}" type="number" min="0" step="0.01" value="${escapeHTML(item.amount ?? "")}" /></label>
              <label class="field"><span>Factuurdatum</span><input data-invoice-date="${item.id}" type="date" value="${escapeHTML(item.date || todayISO())}" /></label>
              <label class="field"><span>Vervaldatum</span><input data-invoice-due="${item.id}" type="date" value="${escapeHTML(item.dueDate || "")}" /></label>
            </div>
          </div>
          <div class="finance-card-actions invoice-actions">
            <select data-admin-status="${item.id}" aria-label="Betaalstatus factuur ${escapeHTML(invoiceNumber(item))}">
              ${paymentStatusOptions(item.status)}
            </select>
            <button class="primary-btn" data-save-invoice="${item.id}" type="button">Factuur opslaan</button>
            <button class="secondary-btn" data-download-invoice="${item.id}" type="button">Download factuur</button>
            <button class="danger-btn" data-remove-admin="${item.id}" type="button">Verwijderen</button>
          </div>
        </div>
      `).join("")
    : `<div class="empty-mini">Nog geen facturen voor deze selectie. Plan een afspraak of voeg administratie van type Factuur toe.</div>`;
}

function renderInvoicePage() {
  const target = $("#invoicePageList");
  const kpis = $("#invoicePageKpis");
  if (!target || !kpis || !isTrainer()) return;
  const invoices = financeAdminItems().filter((item) => item.type === "invoice");
  const openInvoices = invoices.filter((item) => item.status !== "paid");
  const paidInvoices = invoices.filter((item) => item.status === "paid");
  const total = invoices.reduce((sum, item) => sum + number(item.amount, 0), 0);
  const paid = paidInvoices.reduce((sum, item) => sum + number(item.amount, 0), 0);
  kpis.innerHTML = [
    ["Facturen", invoices.length, "totaal"],
    ["Openstaand", openInvoices.length, "niet betaald"],
    ["Betaald", currency(paid), "ontvangen"],
    ["Totaal", currency(total), "gefactureerd"]
  ].map(([label, value, sub]) => `<div class="kpi"><span>${label}</span><strong>${value}</strong><small>${sub}</small></div>`).join("");
  target.innerHTML = invoices.length
    ? invoices.map((item) => `
      <div class="finance-card invoice-card premium-invoice-card">
        <div>
          <span class="eyebrow">${paymentStatusLabel(item.status)}</span>
          ${item.appointmentSequence ? `<span class="appointment-sequence-badge">Afspraak ${escapeHTML(item.appointmentSequence)} van ${escapeHTML(monthLabel(item.appointmentMonth || monthKey(item.date || "")))}</span>` : ""}
          <strong>${escapeHTML(invoiceNumber(item))}</strong>
          <span>${item.clientId ? escapeHTML(clientNameById(item.clientId)) : "Geen lid gekoppeld"}</span>
          <span class="muted">Pakket: ${escapeHTML(item.clientId ? clientPackageLabel(state.clients.find((clientItem) => clientItem.id === item.clientId)) : "Geen pakket gekozen")}</span>
          <div class="invoice-edit-grid">
            <label class="field"><span>Omschrijving</span><input data-invoice-description="${item.id}" value="${escapeHTML(item.description || "")}" /></label>
            <label class="field"><span>Bedrag</span><input data-invoice-amount="${item.id}" type="number" min="0" step="0.01" value="${escapeHTML(item.amount ?? "")}" /></label>
            <label class="field"><span>Factuurdatum</span><input data-invoice-date="${item.id}" type="date" value="${escapeHTML(item.date || todayISO())}" /></label>
            <label class="field"><span>Vervaldatum</span><input data-invoice-due="${item.id}" type="date" value="${escapeHTML(item.dueDate || "")}" /></label>
          </div>
        </div>
        <div class="finance-card-actions invoice-actions">
          <select data-admin-status="${item.id}" aria-label="Betaalstatus factuur ${escapeHTML(invoiceNumber(item))}">
            ${paymentStatusOptions(item.status)}
          </select>
          <button class="primary-btn" data-save-invoice="${item.id}" type="button">Factuur opslaan</button>
          <button class="secondary-btn" data-download-invoice="${item.id}" type="button">Download factuur</button>
          <button class="danger-btn" data-remove-admin="${item.id}" type="button">Verwijderen</button>
        </div>
      </div>
    `).join("")
    : `<div class="empty-state">Nog geen facturen. Plan een afspraak of voeg een factuur toe bij Administratie.</div>`;
}

function renderSettingsPage() {
  const target = $("#settingsOverview");
  if (!target || !isTrainer()) return;
  const settings = invoiceSettings();
  const types = appointmentTypes();
  const rates = financeRates();
  target.innerHTML = `
    <div class="settings-layout">
      <div class="settings-hero">
        <p class="eyebrow">Instellingen</p>
        <h1>Zelf beheren zonder Codex nodig te hebben.</h1>
        <div class="settings-feature-grid">
          <button class="settings-feature-card" data-settings-jump="business" type="button">
            <strong>Bedrijfsgegevens</strong>
            <span>Logo, bedrijfsnaam, adres, KvK, BTW-id, IBAN, email, telefoon.</span>
          </button>
          <button class="settings-feature-card" data-settings-jump="invoice-settings-block" type="button">
            <strong>Factuurinstellingen</strong>
            <span>Betaaltermijn, BTW percentage, factuurvoet, nummering en PDF stijl.</span>
          </button>
          <button class="settings-feature-card" data-settings-jump="coaching-settings-block" type="button">
            <strong>Coachingbeheer</strong>
            <span>Afspraaktypes, prijzen, categorieën, kleuren en standaardduur.</span>
          </button>
        </div>
      </div>
      <section class="panel settings-card settings-invoice-card">
        <div class="panel-head">
          <div>
            <p class="eyebrow">Facturen</p>
            <h2 id="business">Bedrijfsgegevens en facturen</h2>
          </div>
          <span class="status ok">Wordt gebruikt in downloads</span>
        </div>
        <form id="invoiceSettingsForm" class="settings-form-grid">
          <label class="field"><span>Bedrijfsnaam</span><input name="businessName" value="${escapeHTML(settings.businessName || "")}" /></label>
          <label class="field"><span>Naam eigenaar</span><input name="ownerName" value="${escapeHTML(settings.ownerName || "")}" /></label>
          <label class="field"><span>Logo URL</span><input name="logoUrl" value="${escapeHTML(settings.logoUrl || "")}" /></label>
          <label class="field"><span>E-mail</span><input name="email" type="email" value="${escapeHTML(settings.email || "")}" /></label>
          <label class="field"><span>Telefoon</span><input name="phone" value="${escapeHTML(settings.phone || "")}" /></label>
          <label class="field"><span>Adres</span><input name="address" value="${escapeHTML(settings.address || "")}" /></label>
          <label class="field"><span>Postcode / plaats</span><input name="postalCity" value="${escapeHTML(settings.postalCity || "")}" /></label>
          <label class="field"><span>Land</span><input name="country" value="${escapeHTML(settings.country || "")}" /></label>
          <label class="field"><span>BTW nummer</span><input name="vatNumber" value="${escapeHTML(settings.vatNumber || "")}" placeholder="NL..." /></label>
          <label class="field"><span>KvK nummer</span><input name="chamberNumber" value="${escapeHTML(settings.chamberNumber || "")}" /></label>
          <label class="field"><span>IBAN</span><input name="iban" value="${escapeHTML(settings.iban || "")}" /></label>
          <label class="field"><span>BTW %</span><input name="vatPercent" type="number" min="0" step="0.1" value="${escapeHTML(settings.vatPercent ?? 21)}" /></label>
          <label class="field"><span>Betaaltermijn dagen</span><input name="paymentTermDays" type="number" min="0" step="1" value="${escapeHTML(settings.paymentTermDays ?? 14)}" /></label>
          <label class="field full"><span>Factuurtekst</span><textarea name="note" rows="3">${escapeHTML(settings.note || "")}</textarea></label>
          <h3 id="invoice-settings-block" class="settings-subtitle">Factuurinstellingen</h3>
          <div class="settings-save-row">
            <button class="primary-btn" type="submit">Factuurinstellingen opslaan</button>
            <span class="save-feedback" data-save-feedback="invoice-settings"></span>
          </div>
        </form>
      </section>
      <section id="coaching-settings-block" class="panel settings-card coaching-settings-card">
        <div class="panel-head">
          <div>
            <p class="eyebrow">Coachingbeheer</p>
            <h2>Afspraaktypes en tarieven aanpassen</h2>
          </div>
          <span class="muted">Wordt gebruikt in Agenda en Financien</span>
        </div>
        <form id="settingsAppointmentTypeForm" class="settings-form-grid compact-settings-form">
          <label class="field"><span>Naam</span><input name="name" placeholder="Bijv. Personal training" required /></label>
          <label class="field"><span>Duur min</span><input name="duration" type="number" min="0" step="5" placeholder="60" /></label>
          <label class="field"><span>Prijs</span><input name="price" type="number" min="0" step="0.01" placeholder="60" /></label>
          <label class="field"><span>Categorie</span><input name="category" placeholder="Training" /></label>
          <label class="field"><span>Locatie</span><input name="location" placeholder="Hoogerheide" /></label>
          <label class="field"><span>Kleur</span><input name="color" type="color" value="#c89312" /></label>
          <div class="settings-save-row"><button class="primary-btn" type="submit">Afspraaktype toevoegen</button></div>
        </form>
        <div class="settings-type-list">
          ${types.map((type) => {
            const color = safeCssColor(type.color);
            return `
              <div class="settings-type-row" style="--type-color:${color}">
                <span class="type-swatch" style="background:${color}"></span>
                <input data-settings-type-name="${type.id}" value="${escapeHTML(type.name || "")}" />
                <input data-settings-type-duration="${type.id}" type="number" min="0" step="5" value="${escapeHTML(type.duration ?? "")}" placeholder="min" />
                <input data-settings-type-price="${type.id}" type="number" min="0" step="0.01" value="${escapeHTML(type.price ?? "")}" placeholder="prijs" />
                <input data-settings-type-category="${type.id}" value="${escapeHTML(type.category || "")}" placeholder="categorie" />
                <input data-settings-type-location="${type.id}" value="${escapeHTML(type.location || "")}" placeholder="locatie" />
                <input data-settings-type-color="${type.id}" type="color" value="${escapeHTML(color)}" />
                <button class="secondary-btn" data-save-settings-appointment-type="${type.id}" type="button">Opslaan</button>
                <button class="danger-btn" data-remove-settings-appointment-type="${type.id}" type="button">Verwijderen</button>
              </div>
            `;
          }).join("")}
        </div>
        <div class="settings-rate-list">
          <h3 class="settings-subtitle">Tarieven</h3>
          ${rates.map((rate) => `
            <div class="settings-rate-row">
              <input data-settings-rate-name="${rate.id}" value="${escapeHTML(rate.name || "")}" />
              <input data-settings-rate-amount="${rate.id}" type="number" min="0" step="0.01" value="${escapeHTML(rate.amount ?? "")}" />
              <button class="secondary-btn" data-save-settings-rate="${rate.id}" type="button">Tarief opslaan</button>
            </div>
          `).join("")}
        </div>
      </section>
      <div class="settings-grid">
      <section class="panel settings-card">
        <p class="eyebrow">Weergave</p>
        <h2>Thema</h2>
        <p class="muted">Wissel direct tussen donker en licht zonder je data te wijzigen.</p>
        <button id="settingsThemeToggle" class="primary-btn" type="button">${state.ui.theme === "dark" ? "Licht thema" : "Donker thema"}</button>
      </section>
      <section class="panel settings-card">
        <p class="eyebrow">Account</p>
        <h2>${escapeHTML(state.trainerAccount?.name || state.ui.authName || "Trainer")}</h2>
        <p class="muted">${escapeHTML(state.trainerAccount?.email || state.ui.authEmail || "Geen e-mail zichtbaar")}</p>
        <span class="status ok">${isOnlineMode() ? "Supabase actief" : "Lokale preview"}</span>
      </section>
      <section class="panel settings-card">
        <p class="eyebrow">Portaal</p>
        <h2>App redirect</h2>
        <p class="muted">${APP_AUTH_REDIRECT_URL}</p>
        <span class="status ok">Uitnodigingen en resetlinks blijven naar de webapp gaan.</span>
      </section>
      <section class="panel settings-card">
        <p class="eyebrow">Data</p>
        <h2>Veilig bewaren</h2>
        <p class="muted">Leden, afspraken, schema's, logs, administratie en facturen blijven gekoppeld aan dezelfde bestaande data.</p>
      </section>
      </div>
    </div>
  `;
}

function renderRoleVisibility() {
  window.FMZ_THEME?.apply();
  document.body.classList.toggle("password-required", passwordSetupRequired);
  document.body.classList.toggle("logged-in", isLoggedIn() && !passwordSetupRequired);
  document.body.classList.toggle("logged-out", !isLoggedIn() || passwordSetupRequired);
  document.body.classList.toggle("trainer-mode", state.ui.role === "trainer");
  document.body.classList.toggle("client-mode", state.ui.role === "client");
  $("#currentUserLabel").textContent = isLoggedIn() ? `${state.ui.authName || state.ui.authEmail} (${state.ui.role === "trainer" ? "Trainer" : "Lid"})` : "";
  renderOnlineStatus();
}

function renderWeekLabels() {
  document.querySelectorAll("[data-week-label]").forEach((label) => {
    label.textContent = formatWeekRange(activeWeekStart());
  });
}

function renderAll() {
  saveState();
  renderRoleVisibility();
  renderWeekLabels();
  renderSelectors();
  renderTrainerDashboard();
  renderClientHome();
  renderClients();
  renderGoalForm();
  renderTraining();
  renderTrainingLog();
  renderNutrition();
  renderNutritionLog();
  renderTrackersOverview();
  renderSteps();
  renderProgress();
  renderWellbeing();
  renderSleep();
  renderWater();
  renderAgenda();
  renderFinance();
  renderAdministration();
  renderInvoicePage();
  renderSettingsPage();
}

function createClientProfile({ name, email, password = "", goal = "", registered = false, profile = {}, startDate = "" }) {
  const profileData = { ...defaultClientProfileData(), ...profile };
  const cleanName = name.trim() || `${profileData.firstName} ${profileData.lastName}`.trim();
  return {
    id: `c${Date.now()}${Math.random().toString(16).slice(2)}`,
    name: cleanName,
    email: String(email).trim().toLowerCase(),
    password,
    registered,
    profile: profileData,
    goal: goal.trim(),
    startDate: startDate || todayISO(),
    goals: {
      kcalTraining: 2600,
      kcalRest: 2300,
      protein: 160,
      carbsTraining: 250,
      carbsRest: 180,
      fat: 70,
      steps: 10000,
      sleep: 8,
      water: 3,
      wellbeing: 8,
      targetWeight: ""
    },
    planSummary: "Plan nog invullen.",
    trainingPlan: [],
    trainingAttendanceByWeek: {},
    nutritionPlan: [],
    foodLog: [],
    steps: DAYS.map((day) => ({ day, value: "" })),
    stepsByWeek: {},
    dailyWeight: DAYS.map((day) => ({ day, value: "" })),
    dailyWeightByWeek: {},
    measurements: [],
    wellbeing: DAYS.map((day) => ({ day, energy: "", stress: "", motivation: "", mood: "" })),
    wellbeingByWeek: {},
    sleep: DAYS.map((day) => ({ day, hours: "", quality: "", bed: "", wake: "" })),
    sleepByWeek: {},
    water: 0,
    waterByWeek: {},
    appointments: []
  };
}

async function addClient(form) {
  const data = new FormData(form);
  const email = String(data.get("email")).trim().toLowerCase();
  const profileData = {
    firstName: String(data.get("firstName") || "").trim(),
    lastName: String(data.get("lastName") || "").trim(),
    phone: String(data.get("phone") || "").trim(),
    birthDate: data.get("birthDate") || "",
    age: data.get("age") === "" ? "" : number(data.get("age")),
    height: data.get("height") === "" ? "" : number(data.get("height")),
    currentWeight: data.get("currentWeight") === "" ? "" : number(data.get("currentWeight")),
    address: String(data.get("address") || "").trim(),
    postalCode: String(data.get("postalCode") || "").trim(),
    city: String(data.get("city") || "").trim(),
    country: String(data.get("country") || "").trim() || "Nederland",
    emergencyName: String(data.get("emergencyName") || "").trim(),
    emergencyPhone: String(data.get("emergencyPhone") || "").trim(),
    injuries: String(data.get("injuries") || "").trim(),
    package: String(data.get("package") || "").trim()
  };
  const name = `${profileData.firstName} ${profileData.lastName}`.trim();
  const message = $("#clientInviteMessage");
  if (message) {
    message.className = "form-note";
    message.textContent = "";
  }
  if (state.clients.some((item) => item.email === email)) {
    alert("Er bestaat al een client met dit e-mailadres.");
    return;
  }
  const profile = createClientProfile({
    name,
    email,
    password: data.get("password") || "client123",
    goal: data.get("goal").trim(),
    registered: false,
    profile: profileData,
    startDate: data.get("startDate") || todayISO()
  });
  profile.goals.kcalTraining = number(data.get("kcalTraining"));
  profile.goals.kcalRest = number(data.get("kcalRest"));
  profile.goals.protein = number(data.get("protein"));
  profile.goals.steps = number(data.get("steps"));
  profile.goals.targetWeight = data.get("targetWeight") === "" ? "" : number(data.get("targetWeight"));
  state.clients.push(profile);
  state.ui.selectedClientId = profile.id;
  form.reset();
  form.elements.password.value = "client123";
  saveState();
  renderAll();
  if (isOnlineMode()) {
    try {
      if (message) message.textContent = "Client gekoppeld. Uitnodigingsmail wordt verzonden...";
      await saveStateToCloud();
      await inviteClientOnline(profile);
      if (message) {
        message.className = "form-note ok";
        message.textContent = "Client gekoppeld en uitnodigingsmail verzonden.";
      }
    } catch (error) {
      if (message) {
        message.className = "form-note error";
        message.textContent = `Client is toegevoegd, maar de uitnodigingsmail lukte niet: ${error.message}`;
      }
    }
  } else if (message) {
    message.textContent = "Demo modus: online uitnodigingsmail werkt zodra Supabase is ingesteld.";
  }
}

function mealTypeLabel(mealType) {
  return MEAL_LABELS[mealType] || "Maaltijd";
}

function normalizeMealType(value = "") {
  const key = String(value || "").trim().toLowerCase();
  if (MEAL_LABELS[key]) return key;
  if (/ontbijt|breakfast/.test(key)) return "breakfast";
  if (/late|nacht|avond snack|night/.test(key)) return "late";
  if (/tussendoor|tussendoortje|snack/.test(key)) return "snack";
  if (/lunch|middag/.test(key)) return "lunch";
  if (/diner|dinner|avond/.test(key)) return "dinner";
  return "lunch";
}

function mealTypeOptions(selected = "breakfast") {
  return MEAL_SECTIONS
    .map(([id, label]) => `<option value="${id}" ${id === selected ? "selected" : ""}>${label}</option>`)
    .join("");
}

function openNutritionMeal() {
  const current = state.ui.openNutritionMeal;
  return MEAL_SECTIONS.some(([id]) => id === current) ? current : "";
}

function renderMealAccordion(selected, { checklist = false } = {}) {
  const open = openNutritionMeal();
  return MEAL_SECTIONS
    .map(([mealType, label]) => {
      const items = selected.nutritionPlan
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => normalizeMealType(item.mealType || item.meal) === mealType && (isTrainer() || item.published !== false));
      const totalKcal = items.reduce((sum, { item }) => sum + number(item.kcal), 0);
      const isOpen = open === mealType;
      return `
        <div class="meal-accordion ${isOpen ? "open" : ""}">
          <button class="meal-accordion-head" data-nutrition-group="${mealType}" type="button" aria-expanded="${isOpen}">
            <span>${label}</span>
            <small>${items.length} optie${items.length === 1 ? "" : "s"}${totalKcal ? ` | ${fmt(totalKcal)} kcal` : ""}</small>
          </button>
          <div class="meal-accordion-body">
            ${
              isOpen
                ? (items.length ? items.map(({ item, index }) => renderMealOption(item, index, checklist)).join("") : `<div class="empty-state">Nog geen opties voor ${label.toLowerCase()}.</div>`)
                : ""
            }
          </div>
        </div>
      `;
    })
    .join("");
}

function renderMealOption(item, index, checklist = false) {
  const mealLog = mealWeekLog(item);
  return `
    <div class="meal-option-card">
      <div class="meal-option-main">
        <strong>${item.meal}</strong>
        <small>${escapeHTML(item.schemaName || "Voedingsschema")}</small>
        <span>${item.items || "-"}</span>
        <p>${fmt(item.kcal)} kcal | ${fmt(item.protein)}g eiwit | ${fmt(item.carbs)}g kh | ${fmt(item.fat)}g vet</p>
      </div>
      ${
        checklist
          ? `
            <label class="field">
              <span>Uitvoering</span>
              <select data-meal-status="${index}">
                ${["", "Gegeten zoals plan", "Anders gegeten", "Niet gegeten"].map((value) => `<option value="${value}" ${value === mealLog.status ? "selected" : ""}>${value || "Nog niet ingevuld"}</option>`).join("")}
              </select>
            </label>
            <label class="field">
              <span>Opmerking / vervanging</span>
              <textarea data-meal-alternative="${index}" rows="2" placeholder="Bij anders gegeten: wat was anders?">${mealLog.alternative || ""}</textarea>
            </label>
          `
          : `${isTrainer() ? `<button class="danger-btn" data-remove-meal="${index}" type="button">Verwijder</button>` : ""}`
      }
      ${isTrainer() ? `
        <div class="schema-card-actions nutrition-publish-actions">
          <span class="status ${item.published === false ? "" : "ok"}">${item.published === false ? "Concept" : "Zichtbaar voor lid"}</span>
          ${item.published === false ? `<button class="primary-btn" data-publish-meal="${index}" type="button">Beschikbaar stellen</button>` : ""}
        </div>
      ` : ""}
    </div>
  `;
}

function renderFoodLogCards(selected, entries) {
  if (!entries.length) return `<div class="empty-state">In deze week is nog niets gelogd.</div>`;
  const byDate = new Map();
  entries.forEach((item) => {
    const date = item.date || todayISO();
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date).push(item);
  });
  return [...byDate.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, items]) => {
      const totals = sumFoodEntries(items);
      return `
        <div class="food-log-day">
          <div class="food-log-day-head">
            <strong>${formatLongDutchDate(date)}</strong>
            <span>${fmt(totals.kcal)} kcal | ${fmt(totals.protein)}g eiwit | ${fmt(totals.carbs)}g kh | ${fmt(totals.fat)}g vet</span>
          </div>
          <div class="food-log-list">
            ${items.map((item) => {
              const originalIndex = selected.foodLog.indexOf(item);
              return `
                <div class="food-log-card">
                  <div>
                    <strong>${escapeHTML(item.name)}</strong>
                    <span>${item.logType === "nutrition-log" ? `${escapeHTML(mealTypeLabel(item.mealType))} | ${escapeHTML(item.status || "Nog niet ingevuld")}` : `${fmt(item.amount ?? item.grams, item.unit === "l" ? 2 : 0)}${escapeHTML(item.unit || "g")}`}${item.note ? ` | ${escapeHTML(item.note)}` : ""}</span>
                  </div>
                  <div class="food-log-macros">
                    <span>${fmt(item.kcal)} kcal</span>
                    <span>${fmt(item.protein)}g E</span>
                    <span>${fmt(item.carbs)}g KH</span>
                    <span>${fmt(item.fat)}g V</span>
                  </div>
                  ${isTrainer() ? "" : `<button class="danger-btn" data-remove-food="${originalIndex}" type="button">Verwijder</button>`}
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `;
    })
    .join("");
}

function nutritionLogEntries(selected) {
  return selected.foodLog.filter((item) => item.logType === "nutrition-log" && isDateInActiveWeek(item.date || ""));
}

function nutritionLogEntry(selected, date, mealType) {
  return selected.foodLog.find((item) => item.logType === "nutrition-log" && item.date === date && item.mealType === mealType);
}

function mealOptionsForType(selected, mealType) {
  return selected.nutritionPlan.filter((item) => normalizeMealType(item.mealType || item.meal) === mealType && (isTrainer() || item.published !== false));
}

function plannedMealOptionOptions(selected, mealType, selectedId = "") {
  const options = mealOptionsForType(selected, mealType);
  return `<option value="">Kies optie uit schema</option>${options
    .map((item) => `<option value="${item.id}" ${item.id === selectedId ? "selected" : ""}>${item.meal}</option>`)
    .join("")}`;
}

function savedNutritionLogTotals(selected) {
  return sumFoodEntries(nutritionLogEntries(selected).filter((item) => item.status === "Gegeten zoals plan"));
}

function renderDailyFoodLogGrid(selected) {
  const days = weekDates(activeWeekStart());
  const activeDate = todayISO();
  const weekTodayIndex = days.findIndex((item) => item.date === activeDate);
  const activeIndex = Math.max(0, Math.min(6, number(state.ui.trackerDayIndex, weekTodayIndex >= 0 ? weekTodayIndex : todayIndex())));
  const activeDay = days[activeIndex] || days[0];
  const dayEntries = nutritionLogEntries(selected).filter((item) => item.date === activeDay.date);
  const dayTotals = sumFoodEntries(dayEntries.filter((item) => item.status === "Gegeten zoals plan"));
  return `
    <div class="tracker-day-tabs food-log-day-tabs" aria-label="Kies dag voor voedingslog">
      ${days.map((item, index) => `
        <button class="tracker-day-tab ${index === activeIndex ? "active" : ""} ${item.date === activeDate ? "today" : ""}" data-tracker-day-index="${index}" type="button">
          <strong>${escapeHTML(item.day)}</strong>
          <span>${formatShortDate(item.date)}</span>
        </button>
      `).join("")}
    </div>
    <div class="food-log-week single-day">
      <div class="food-log-day-column active">
        <div class="food-log-column-head">
          <strong>${escapeHTML(activeDay.day)}</strong>
          <span>${formatShortDate(activeDay.date)} | ${fmt(dayTotals.kcal)} kcal | ${fmt(dayTotals.protein)}g eiwit | ${fmt(dayTotals.carbs)}g kh | ${fmt(dayTotals.fat)}g vet</span>
        </div>
        ${MEAL_SECTIONS.map(([mealType, label]) => {
          const entry = nutritionLogEntry(selected, activeDay.date, mealType) || {};
          const options = mealOptionsForType(selected, mealType);
          return `
            <div class="food-log-meal-cell">
              <strong>${label}</strong>
              <select data-food-plan="${activeDay.date}:${mealType}" ${options.length ? "" : "disabled"}>
                ${plannedMealOptionOptions(selected, mealType, entry.planMealId || "")}
              </select>
              <select data-food-status="${activeDay.date}:${mealType}">
                ${["", "Gegeten zoals plan", "Anders gegeten", "Niet gegeten"].map((value) => `<option value="${value}" ${value === (entry.status || "") ? "selected" : ""}>${value || "Nog niet ingevuld"}</option>`).join("")}
              </select>
              <textarea data-food-note="${activeDay.date}:${mealType}" rows="2" placeholder="Opmerking">${escapeHTML(entry.note || "")}</textarea>
              <button class="primary-btn tracker-save-btn" data-save-food-log="${activeDay.date}:${mealType}" type="button">Opslaan</button>
              <span class="save-feedback" data-save-feedback="food-${activeDay.date}-${mealType}">${entry.savedAt ? "Opgeslagen" : ""}</span>
            </div>
          `;
        }).join("")}
      </div>
    </div>
  `;
}

function renderNutritionLog() {
  const selected = client();
  if (!hasSelectedClient(selected)) {
    $("#dailyFoodTotals").innerHTML = "";
    $("#weeklyFoodLogGrid").innerHTML = emptyTrackerState("Voeg eerst een client toe om voeding te loggen.");
    $("#actualFoodLogCards").innerHTML = "";
    return;
  }
  const totals = savedNutritionLogTotals(selected);
  $("#dailyFoodTotals").innerHTML = [
    ["Kcal opgeslagen", fmt(totals.kcal), "deze week"],
    ["Eiwit", `${fmt(totals.protein)}g`, "opgeslagen"],
    ["KH", `${fmt(totals.carbs)}g`, "opgeslagen"],
    ["Vet", `${fmt(totals.fat)}g`, "opgeslagen"]
  ]
    .map(([label, value, sub]) => `<div><span>${label}</span><strong>${value}</strong><span>${sub}</span></div>`)
    .join("");

  if (isTrainer()) {
    $("#weeklyFoodLogGrid").innerHTML = emptyTrackerState("Trainerweergave: hieronder staan de opgeslagen voedingslogs van de client.");
  } else {
    $("#weeklyFoodLogGrid").innerHTML = selected.nutritionPlan.some((item) => item.published !== false)
      ? renderDailyFoodLogGrid(selected)
      : emptyTrackerState("Je trainer heeft nog geen voedingsschema klaargezet.");
  }
  const activeDate = weekDates(activeWeekStart())[Math.max(0, Math.min(6, number(state.ui.trackerDayIndex, todayIndex())))]?.date || todayISO();
  const visibleEntries = isTrainer()
    ? nutritionLogEntries(selected)
    : nutritionLogEntries(selected).filter((item) => item.date === activeDate);
  $("#actualFoodLogCards").innerHTML = renderFoodLogCards(selected, visibleEntries);
}

async function saveFoodLogEntry(date, mealType) {
  const selected = client();
  if (!hasSelectedClient(selected)) return;
  const key = `food-${date}-${mealType}`;
  const planMealId = document.querySelector(`[data-food-plan="${date}:${mealType}"]`)?.value || "";
  const status = document.querySelector(`[data-food-status="${date}:${mealType}"]`)?.value || "";
  const note = document.querySelector(`[data-food-note="${date}:${mealType}"]`)?.value || "";
  const planned = selected.nutritionPlan.find((item) => item.id === planMealId);
  let entry = nutritionLogEntry(selected, date, mealType);
  if (!entry) {
    entry = {
      id: `food-${Date.now()}${Math.random().toString(16).slice(2)}`,
      logType: "nutrition-log",
      date,
      mealType
    };
    selected.foodLog.push(entry);
  }
  entry.planMealId = planMealId;
  entry.name = planned?.meal || mealTypeLabel(mealType);
  entry.status = status;
  entry.note = note;
  entry.unit = "plan";
  entry.amount = status === "Gegeten zoals plan" ? 1 : "";
  entry.grams = "";
  entry.kcal = status === "Gegeten zoals plan" ? number(planned?.kcal) : 0;
  entry.protein = status === "Gegeten zoals plan" ? number(planned?.protein) : 0;
  entry.carbs = status === "Gegeten zoals plan" ? number(planned?.carbs) : 0;
  entry.fat = status === "Gegeten zoals plan" ? number(planned?.fat) : 0;
  entry.savedAt = new Date().toISOString();

  saveState();
  try {
    if (isOnlineMode() && onlineProfile && !onlineReady) {
      throw new Error("Online verbinding is nog niet klaar.");
    }
    if (isOnlineMode() && onlineReady && onlineProfile) {
      window.clearTimeout(cloudSaveTimer);
      const result = await saveStateToCloud();
      if (!result?.ok) throw result?.error || new Error("Supabase opslaan mislukt.");
    }
    renderNutritionLog();
    setSaveFeedback(key, "Opgeslagen");
  } catch (error) {
    renderNutritionLog();
    setSaveFeedback(key, `Opslaan mislukt: ${error.message}`, true);
  }
}

function mergeRecipeParts(parts) {
  const merged = new Map();
  parts.forEach((part) => {
    const current = merged.get(part.product.id);
    if (current) current.grams += part.grams;
    else merged.set(part.product.id, { ...part });
  });
  return [...merged.values()];
}

function buildRecipeFromTemplate(template, target, mealType) {
  const proteinProduct = productById(template.protein) || PRODUCTS[0];
  const carbProduct = productById(template.carb) || PRODUCTS[0];
  const fatProduct = productById(template.fat) || PRODUCTS[0];
  const volumeProduct = productById(template.volume) || PRODUCTS[0];

  const proteinGrams = proteinProduct.protein ? target.protein / proteinProduct.protein * 100 : 0;
  const carbGrams = carbProduct.carbs ? target.carbs / carbProduct.carbs * 100 : 0;
  const fatGrams = fatProduct.fat ? target.fat / fatProduct.fat * 100 : 0;
  const volumeGrams = template.volumeGrams || (template.style === "low-carb" ? 180 : 120);

  let parts = mergeRecipeParts([
    { product: proteinProduct, grams: roundRecipeGrams(Math.max(40, proteinGrams), proteinProduct) },
    { product: carbProduct, grams: roundRecipeGrams(Math.max(30, carbGrams), carbProduct) },
    { product: fatProduct, grams: roundRecipeGrams(Math.max(5, fatGrams), fatProduct) },
    { product: volumeProduct, grams: roundRecipeGrams(Math.max(40, volumeGrams), volumeProduct) }
  ]);

  let rows = parts.map(({ product, grams }) => foodEntryFromProduct(product, grams, "g"));
  let totals = sumFoodEntries(rows);
  if (target.kcal > 0 && totals.kcal > 0) {
    const scale = Math.max(0.65, Math.min(1.35, target.kcal / totals.kcal));
    parts = parts.map((item) => ({ ...item, grams: roundRecipeGrams(Math.max(5, item.grams * scale), item.product) }));
    rows = parts.map(({ product, grams }) => foodEntryFromProduct(product, grams, "g"));
    totals = sumFoodEntries(rows);
  }

  return { name: template.name, mealType, style: template.style, rows, totals, target };
}

function generateRecipes(target, mealType, style) {
  const templateKey = mealType === "late" ? "snack" : mealType;
  const templates = RECIPE_TEMPLATES[templateKey] || Object.values(RECIPE_TEMPLATES).flat();
  const preferred = style === "all" ? templates : templates.filter((item) => item.style === style);
  const fallback = templates.filter((item) => !preferred.includes(item));
  return [...preferred, ...fallback].slice(0, 6).map((template) => buildRecipeFromTemplate(template, target, mealType));
}

function recipeIngredients(recipe) {
  return recipe.rows.map((item) => `${item.name} ${formatRecipeAmount(item.grams)}`).join(", ");
}

function notifyAppointment(clientId, appointmentId) {
  const selected = state.clients.find((item) => item.id === clientId);
  const appointment = selected?.appointments.find((item) => item.id === appointmentId);
  if (!selected || !appointment) return;
  const body = `${appointment.type || "Afspraak"} op ${appointment.date} om ${appointment.time}`;
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification(`Afspraak voor ${selected.name}`, { body });
  } else {
    alert(`Melding: ${selected.name} - ${body}`);
  }
}

document.addEventListener("click", async (event) => {
  const target = event.target.closest("button");
  if (!target) return;

  if (target.dataset.navStep) {
    navMenuOpen = false;
    const items = allowedViews();
    if (!items.length) return;
    const currentIndex = Math.max(0, items.findIndex(([id]) => id === currentView));
    const nextIndex = (currentIndex + Number(target.dataset.navStep) + items.length) % items.length;
    showView(items[nextIndex][0]);
    return;
  }
  if (target.dataset.navMenuToggle) {
    navMenuOpen = !navMenuOpen;
    renderNav();
    return;
  }
  if (target.dataset.view) {
    navMenuOpen = false;
    closeAppointmentModal();
    showView(target.dataset.view);
    return;
  }
  if (target.dataset.trainingDay) {
    state.ui.trainingDay = target.dataset.trainingDay;
    renderTraining();
    saveState();
    return;
  }
  if (target.dataset.trackerDayIndex !== undefined) {
    state.ui.trackerDayIndex = Math.max(0, Math.min(6, number(target.dataset.trackerDayIndex, todayIndex())));
    renderTrackersOverview();
    renderNutritionLog();
    saveState();
    return;
  }
  if (target.dataset.settingsJump) {
    document.getElementById(target.dataset.settingsJump)?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  if (target.dataset.planAppointmentType) {
    if (!isTrainer()) return;
    applyAppointmentTypeToForm(target.dataset.planAppointmentType);
    return;
  }
  if (target.dataset.action === "open-view") {
    navMenuOpen = false;
    showView(target.dataset.target);
  }
  if (target.dataset.action === "open-settings-appointment-types") {
    navMenuOpen = false;
    closeAppointmentModal();
    showView("settings");
    setTimeout(() => document.getElementById("coaching-settings-block")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
    return;
  }
  if (target.dataset.action === "focus-appointment-form") {
    openAppointmentModal();
    return;
  }
  if (target.dataset.action === "close-appointment-modal") {
    closeAppointmentModal();
    return;
  }
  if (target.dataset.nutritionGroup) {
    state.ui.openNutritionMeal = state.ui.openNutritionMeal === target.dataset.nutritionGroup ? "" : target.dataset.nutritionGroup;
    renderNutrition();
    saveState();
    return;
  }
  if (target.id === "themeToggle") {
    window.FMZ_OWNER_SETTINGS?.open("appearance");
    return;
  }
  if (target.id === "settingsThemeToggle") {
    window.FMZ_OWNER_SETTINGS?.open("appearance");
    return;
  }
  if (target.dataset.selectClient) {
    state.ui.selectedClientId = target.dataset.selectClient;
    renderAll();
  }
  if (target.dataset.editGoals) {
    state.ui.selectedClientId = target.dataset.editGoals;
    showView("clients");
    setTimeout(() => $("#goalForm")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }
  if (target.dataset.resendInvite) {
    if (!isTrainer()) return;
    const selectedClient = state.clients.find((item) => item.id === target.dataset.resendInvite);
    if (!selectedClient) return;
    const key = `invite-${selectedClient.id}`;
    setSaveFeedback(key, "Uitnodiging versturen...");
    try {
      if (!isOnlineMode() || !onlineProfile || onlineProfile.role !== "trainer") {
        throw new Error("Log online in als trainer om uitnodigingen te versturen.");
      }
      await inviteClientOnline(selectedClient);
      setSaveFeedback(key, "Uitnodiging verzonden");
    } catch (error) {
      setSaveFeedback(key, `Versturen mislukt: ${error.message}`, true);
    }
    return;
  }
  if (target.dataset.saveNextTrainingNote !== undefined) {
    const selected = client();
    if (!isTrainer() || !hasSelectedClient(selected)) return;
    coachWeekNote(selected).nextTraining = $("#nextTrainingNote")?.value || "";
    await persistActionFeedback("next-training-note", "Notitie opgeslagen", renderTrainingLog);
    return;
  }
  if (target.dataset.deleteClient) {
    if (!isTrainer()) return;
    const selectedClient = state.clients.find((item) => item.id === target.dataset.deleteClient);
    if (!selectedClient) return;
    if (!confirm(`Client ${selectedClient.name} verwijderen?`)) return;
    state.clients = state.clients.filter((item) => item.id !== selectedClient.id);
    if (state.ui.selectedClientId === selectedClient.id) state.ui.selectedClientId = state.clients[0]?.id || "";
    renderAll();
  }
  if (target.dataset.removeTraining) {
    client().trainingPlan.splice(Number(target.dataset.removeTraining), 1);
    saveState();
    renderAll();
  }
  if (target.dataset.publishTraining) {
    const exercise = client().trainingPlan[Number(target.dataset.publishTraining)];
    if (!exercise) return;
    exercise.published = true;
    await persistActionFeedback(null, "Trainingsschema beschikbaar gesteld");
    return;
  }
  if (target.dataset.publishTrainingSchema !== undefined) {
    const selected = client();
    if (!hasSelectedClient(selected) || !selected.trainingPlan.length) {
      setSaveFeedback("training-copy", "Geen trainingsschema om beschikbaar te stellen.", true);
      return;
    }
    selected.trainingPlan.forEach((exercise) => {
      exercise.published = true;
    });
    await persistActionFeedback("training-copy", "Trainingsschema beschikbaar voor lid");
    return;
  }
  if (target.dataset.copyTrainingSchema !== undefined) {
    const targetClientId = $("#trainingCopyTarget")?.value || client().id;
    if (!copyTrainingSchemaToClient(targetClientId)) {
      setSaveFeedback("training-copy", "Geen trainingsschema om te kopieren.", true);
      return;
    }
    await persistActionFeedback("training-copy", "Schema gekopieerd");
    return;
  }
  if (target.dataset.addLibraryExercise) {
    const selected = client();
    const item = exerciseLibraryItemById(target.dataset.addLibraryExercise);
    if (!hasSelectedClient(selected) || !item) return;
    selected.trainingPlan.push({
      id: `training-${Date.now()}${Math.random().toString(16).slice(2)}`,
      day: state.ui.trainingDay || "Maandag",
      exercise: item.name,
      group: item.group,
      equipment: item.equipment,
      image: item.image,
      sets: 3,
      reps: "8-10",
      targetWeight: "",
      tempo: "",
      rest: "90s",
      actualSets: "",
      actualReps: "",
      actualWeight: "",
      notes: "",
      published: false
    });
    saveState();
    renderAll();
    return;
  }
  if (target.dataset.removeFood) {
    client().foodLog.splice(Number(target.dataset.removeFood), 1);
    renderAll();
  }
  if (target.dataset.removeCalc) {
    state.trainerCalc.splice(Number(target.dataset.removeCalc), 1);
    renderAll();
  }
  if (target.dataset.resetCalc !== undefined) {
    state.trainerCalc = [];
    renderAll();
    return;
  }
  if (target.dataset.resetFinance !== undefined) {
    if (!confirm("Alleen financiele invoer resetten? Clienten, afspraken, schema's en logs blijven bewaard.")) return;
    resetFinanceOnly();
    const ok = await persistActionFeedback(null, "Financien gereset");
    alert(ok ? "Financien gereset" : "Financien resetten mislukt.");
    return;
  }
  if (target.dataset.resetAdministration !== undefined) {
    if (!confirm("Weet je zeker dat je alle administratiegegevens wilt verwijderen?")) return;
    resetAdministrationOnly();
    const ok = await persistActionFeedback(null, "Administratie gereset");
    alert(ok ? "Administratie gereset" : "Administratie resetten mislukt.");
    return;
  }
  if (target.dataset.saveAppointmentType) {
    const type = appointmentTypes().find((item) => item.id === target.dataset.saveAppointmentType);
    if (!type) return;
    type.name = String(document.querySelector(`[data-appointment-type-name="${type.id}"]`)?.value || type.name).trim() || "Afspraaksoort";
    type.duration = document.querySelector(`[data-appointment-type-duration="${type.id}"]`)?.value === "" ? "" : number(document.querySelector(`[data-appointment-type-duration="${type.id}"]`)?.value, 0);
    type.price = document.querySelector(`[data-appointment-type-price="${type.id}"]`)?.value === "" ? "" : number(document.querySelector(`[data-appointment-type-price="${type.id}"]`)?.value, 0);
    type.category = String(document.querySelector(`[data-appointment-type-category="${type.id}"]`)?.value || "").trim();
    type.location = String(document.querySelector(`[data-appointment-type-location="${type.id}"]`)?.value || "").trim();
    type.capacity = document.querySelector(`[data-appointment-type-capacity="${type.id}"]`)?.value === "" ? "" : number(document.querySelector(`[data-appointment-type-capacity="${type.id}"]`)?.value, 0);
    type.color = document.querySelector(`[data-appointment-type-color="${type.id}"]`)?.value || "#c89312";
    await persistActionFeedback(null, "Afspraaksoort opgeslagen");
    return;
  }
  if (target.dataset.saveSettingsAppointmentType) {
    const type = appointmentTypes().find((item) => item.id === target.dataset.saveSettingsAppointmentType);
    if (!type) return;
    type.name = String(document.querySelector(`[data-settings-type-name="${type.id}"]`)?.value || type.name).trim() || "Afspraaksoort";
    type.duration = document.querySelector(`[data-settings-type-duration="${type.id}"]`)?.value === "" ? "" : number(document.querySelector(`[data-settings-type-duration="${type.id}"]`)?.value, 0);
    type.price = document.querySelector(`[data-settings-type-price="${type.id}"]`)?.value === "" ? "" : number(document.querySelector(`[data-settings-type-price="${type.id}"]`)?.value, 0);
    type.category = String(document.querySelector(`[data-settings-type-category="${type.id}"]`)?.value || "").trim();
    type.location = String(document.querySelector(`[data-settings-type-location="${type.id}"]`)?.value || "").trim();
    type.color = document.querySelector(`[data-settings-type-color="${type.id}"]`)?.value || "#c89312";
    await persistActionFeedback(null, "Afspraaktype opgeslagen");
    renderSettingsPage();
    renderAgenda();
    return;
  }
  if (target.dataset.removeSettingsAppointmentType) {
    const inUse = allAppointments().some((item) => item.source?.appointmentTypeId === target.dataset.removeSettingsAppointmentType);
    if (inUse) {
      alert("Deze afspraaksoort is nog in gebruik bij afspraken.");
      return;
    }
    if (!confirm("Afspraaktype verwijderen? Bestaande afspraken blijven bewaard.")) return;
    state.trainerFinance.appointmentTypes = appointmentTypes().filter((item) => item.id !== target.dataset.removeSettingsAppointmentType);
    await persistActionFeedback(null, "Afspraaktype verwijderd");
    renderSettingsPage();
    renderAgenda();
    return;
  }
  if (target.dataset.saveSettingsRate) {
    const rate = rateById(target.dataset.saveSettingsRate);
    if (!rate) return;
    rate.name = String(document.querySelector(`[data-settings-rate-name="${rate.id}"]`)?.value || rate.name).trim() || "Tarief";
    rate.amount = number(document.querySelector(`[data-settings-rate-amount="${rate.id}"]`)?.value, 0);
    await persistActionFeedback(null, "Tarief opgeslagen");
    renderSettingsPage();
    renderFinance();
    return;
  }
  if (target.dataset.removeAppointmentType) {
    const inUse = allAppointments().some((item) => item.source.appointmentTypeId === target.dataset.removeAppointmentType);
    if (inUse) {
      alert("Deze afspraaksoort is nog in gebruik bij afspraken.");
      return;
    }
    if (!confirm("Afspraaksoort verwijderen? Bestaande afspraken blijven bewaard.")) return;
    state.trainerFinance.appointmentTypes = appointmentTypes().filter((item) => item.id !== target.dataset.removeAppointmentType);
    await persistActionFeedback(null, "Afspraaksoort verwijderd");
    return;
  }
  if (target.dataset.financeTab) {
    state.ui.financeTab = target.dataset.financeTab;
    renderFinance();
    saveState();
    return;
  }
  if (target.dataset.saveRate) {
    const rate = rateById(target.dataset.saveRate);
    if (!rate) return;
    const nameInput = document.querySelector(`[data-rate-name="${rate.id}"]`);
    const amountInput = document.querySelector(`[data-rate-amount="${rate.id}"]`);
    rate.name = String(nameInput?.value || rate.name).trim() || "Tarief";
    rate.amount = number(amountInput?.value, 0);
    renderAll();
    return;
  }
  if (target.dataset.saveFinance) {
    const [clientId, appointmentId] = target.dataset.saveFinance.split(":");
    const selected = state.clients.find((item) => item.id === clientId);
    const appointment = findAppointment(clientId, appointmentId);
    if (!appointment) return;
    const rateId = document.querySelector(`[data-finance-rate="${clientId}:${appointmentId}"]`)?.value || "";
    const rate = rateById(rateId);
    appointment.rateId = rate?.id || "";
    appointment.rateName = rate?.name || "";
    const amountInput = document.querySelector(`[data-finance-amount="${clientId}:${appointmentId}"]`)?.value ?? "";
    appointment.amount = amountInput === "" ? "" : number(amountInput, 0);
    appointment.paymentStatus = document.querySelector(`[data-finance-payment="${clientId}:${appointmentId}"]`)?.value === "paid" ? "paid" : "unpaid";
    syncAppointmentAdminItem(selected, appointment);
    renderAll();
    return;
  }
  if (target.dataset.saveAdmin) {
    const item = financeAdminItems().find((entry) => entry.id === target.dataset.saveAdmin);
    if (!item) return;
    const statusInput = target.closest(".finance-card")?.querySelector(`[data-admin-status="${item.id}"]`) || document.querySelector(`[data-admin-status="${item.id}"]`);
    item.status = statusInput?.value === "paid" ? "paid" : "unpaid";
    syncAppointmentFromAdminItem(item);
    const ok = await persistActionFeedback(null, "Administratie opgeslagen");
    if (!ok) alert("Administratie opslaan mislukt.");
    return;
  }
  if (target.dataset.saveInvoice) {
    const item = financeAdminItems().find((entry) => entry.id === target.dataset.saveInvoice);
    if (!item) return;
    item.description = String(document.querySelector(`[data-invoice-description="${item.id}"]`)?.value || item.description).trim() || "Factuur";
    item.amount = number(document.querySelector(`[data-invoice-amount="${item.id}"]`)?.value, 0);
    item.date = document.querySelector(`[data-invoice-date="${item.id}"]`)?.value || item.date || todayISO();
    item.dueDate = document.querySelector(`[data-invoice-due="${item.id}"]`)?.value || item.dueDate || "";
    const statusInput = target.closest(".finance-card")?.querySelector(`[data-admin-status="${item.id}"]`) || document.querySelector(`[data-admin-status="${item.id}"]`);
    item.status = statusInput?.value === "paid" ? "paid" : "unpaid";
    syncAppointmentFromAdminItem(item);
    await persistActionFeedback(null, "Factuur opgeslagen");
    renderAll();
    return;
  }
  if (target.dataset.createPackageInvoice !== undefined) {
    if (!isTrainer()) return;
    const form = $("#financeAdminForm");
    const selectedClient = state.clients.find((item) => item.id === form?.elements.clientId?.value) || client();
    if (!hasSelectedClient(selectedClient)) {
      alert("Kies eerst een lid voor de pakketfactuur.");
      return;
    }
    const packageText = clientPackageLabel(selectedClient);
    const packagePrice = clientPackageAmount(selectedClient);
    if (!selectedClient.profile?.package || packageText === "Geen pakket gekozen") {
      alert("Dit lid heeft nog geen pakket gekozen. Kies eerst een pakket bij Leden.");
      return;
    }
    const date = form?.elements.date?.value || todayISO();
    const invoice = {
      id: `admin-${Date.now()}${Math.random().toString(16).slice(2)}`,
      type: "invoice",
      clientId: selectedClient.id,
      appointmentId: "",
      description: `Pakket: ${packageText} - ${monthLabel(date.slice(0, 7))}`,
      date,
      dueDate: form?.elements.dueDate?.value || addDaysISO(date, number(invoiceSettings().paymentTermDays, 14)),
      amount: packagePrice !== "" ? packagePrice : "",
      status: "unpaid",
      invoiceNo: nextInvoiceNumber()
    };
    financeAdminItems().push(invoice);
    const ok = await persistActionFeedback(null, "Pakketfactuur aangemaakt");
    if (!ok) {
      alert("Pakketfactuur opslaan mislukt.");
      return;
    }
    showView("administration");
    return;
  }
  if (target.dataset.downloadInvoice) {
    downloadInvoice(target.dataset.downloadInvoice);
    return;
  }
  if (target.dataset.removeAdmin) {
    if (!confirm("Dit verwijdert alleen dit administratie-item. Clienten, afspraken, schema's en logs blijven bewaard. Doorgaan?")) return;
    const removed = financeAdminItems().find((item) => item.id === target.dataset.removeAdmin);
    if (removed?.appointmentId && removed.clientId) {
      const appointment = findAppointment(removed.clientId, removed.appointmentId);
      if (appointment?.adminItemId === removed.id) {
        delete appointment.adminItemId;
        appointment.adminItemSuppressed = true;
      }
    }
    state.trainerFinance.adminItems = financeAdminItems().filter((item) => item.id !== target.dataset.removeAdmin);
    const ok = await persistActionFeedback(null, "Verwijderd");
    alert(ok ? "Verwijderd" : "Verwijderen mislukt.");
    return;
  }
  if (target.dataset.removeMeal) {
    client().nutritionPlan.splice(Number(target.dataset.removeMeal), 1);
    saveState();
    renderAll();
  }
  if (target.dataset.publishMeal) {
    const meal = client().nutritionPlan[Number(target.dataset.publishMeal)];
    if (!meal) return;
    meal.published = true;
    await persistActionFeedback(null, "Voedingsschema beschikbaar gesteld");
    return;
  }
  if (target.dataset.publishNutritionSchema !== undefined) {
    const selected = client();
    if (!hasSelectedClient(selected) || !selected.nutritionPlan.length) {
      setSaveFeedback("nutrition-copy", "Geen voedingsschema om beschikbaar te stellen.", true);
      return;
    }
    selected.nutritionPlan.forEach((meal) => {
      meal.published = true;
    });
    await persistActionFeedback("nutrition-copy", "Voedingsschema beschikbaar voor lid");
    return;
  }
  if (target.dataset.copyNutritionSchema !== undefined) {
    const targetClientId = $("#nutritionCopyTarget")?.value || client().id;
    if (!copyNutritionSchemaToClient(targetClientId)) {
      setSaveFeedback("nutrition-copy", "Geen voedingsschema om te kopieren.", true);
      return;
    }
    await persistActionFeedback("nutrition-copy", "Schema gekopieerd");
    return;
  }
  if (target.dataset.addRecipeOption) {
    const recipe = recipeOptions[Number(target.dataset.addRecipeOption)];
    if (!recipe) return;
    client().nutritionPlan.push({
      meal: `${mealTypeLabel(recipe.mealType)} - ${recipe.name}`,
      mealType: normalizeMealType(recipe.mealType),
      items: recipeIngredients(recipe),
      kcal: Math.round(recipe.totals.kcal),
      protein: Math.round(recipe.totals.protein),
      carbs: Math.round(recipe.totals.carbs),
      fat: Math.round(recipe.totals.fat),
      schemaName: "Voedingsschema",
      status: "",
      alternative: "",
      published: false
    });
    state.ui.openNutritionMeal = normalizeMealType(recipe.mealType);
    saveState();
    target.textContent = "Toegevoegd";
    target.disabled = true;
    renderNutrition();
  }
  if (target.dataset.waterDay) {
    const selected = client();
    const [index, amount] = target.dataset.waterDay.split(":");
    if (amount === "reset") setWaterDay(selected, index, "");
    else addWaterDay(selected, index, amount);
    renderWater();
    renderTrackersOverview();
    renderClientHome();
    renderTrainerDashboard();
  }
  if (target.dataset.saveTrainingDay) {
    saveTrackerDay("training", target.dataset.saveTrainingDay);
    return;
  }
  if (target.dataset.saveStepsDay) {
    saveTrackerDay("steps", target.dataset.saveStepsDay);
    return;
  }
  if (target.dataset.saveWellbeingDay) {
    saveTrackerDay("wellbeing", target.dataset.saveWellbeingDay);
    return;
  }
  if (target.dataset.saveSleepDay) {
    saveTrackerDay("sleep", target.dataset.saveSleepDay);
    return;
  }
  if (target.dataset.saveWaterDay) {
    saveTrackerDay("water", target.dataset.saveWaterDay);
    return;
  }
  if (target.dataset.saveProgressDay) {
    saveTrackerDay("progress", target.dataset.saveProgressDay);
    return;
  }
  if (target.dataset.saveFoodLog) {
    const [date, mealType] = target.dataset.saveFoodLog.split(":");
    saveFoodLogEntry(date, mealType);
    return;
  }
  if (target.dataset.trackingWeek) {
    if (target.dataset.trackingWeek === "today") {
      state.ui.trackingWeekStart = startOfWeekISO();
    } else {
      state.ui.trackingWeekStart = addDaysISO(activeWeekStart(), Number(target.dataset.trackingWeek) * 7);
    }
    renderAll();
  }
  if (target.dataset.notify) {
    const [clientId, appointmentId] = target.dataset.notify.split(":");
    notifyAppointment(clientId, appointmentId);
  }
  if (target.dataset.editAppointment) {
    if (!isTrainer()) return;
    const [clientId, appointmentId] = target.dataset.editAppointment.split(":");
    const selected = state.clients.find((item) => item.id === clientId);
    const appointment = findAppointment(clientId, appointmentId);
    if (!appointment) return;
    const nextDate = prompt("Datum aanpassen (YYYY-MM-DD)", appointment.date || todayISO());
    if (nextDate === null) return;
    const nextTime = prompt("Tijd aanpassen (HH:MM)", appointment.time || "09:00");
    if (nextTime === null) return;
    const nextType = prompt("Type afspraak", appointment.type || "Afspraak");
    if (nextType === null) return;
    const nextLocation = prompt("Locatie", appointment.location || appointmentTypeById(appointment.appointmentTypeId)?.location || "");
    if (nextLocation === null) return;
    appointment.date = nextDate || appointment.date;
    appointment.day = dayNameFromDate(appointment.date);
    appointment.time = nextTime || appointment.time;
    appointment.type = nextType || appointment.type || "Afspraak";
    appointment.location = nextLocation || appointment.location || "";
    syncAppointmentAdminItem(selected, appointment);
    renderAll();
    return;
  }
  if (target.dataset.deleteAppointment) {
    if (!isTrainer()) return;
    const [clientId, appointmentId] = target.dataset.deleteAppointment.split(":");
    const selected = state.clients.find((item) => item.id === clientId);
    const appointment = selected?.appointments.find((item) => item.id === appointmentId);
    if (!selected || !appointment) return;
    if (!confirm(`Afspraak ${appointment.date || ""} ${appointment.time || ""} verwijderen?`)) return;
    selected.appointments = selected.appointments.filter((item) => item.id !== appointmentId);
    state.trainerFinance.adminItems = financeAdminItems().filter((item) => item.appointmentId !== appointmentId);
    renderAll();
    return;
  }
  if (target.id === "prevWeek") {
    state.ui.calendarWeekStart = addDaysISO(state.ui.calendarWeekStart, -7);
    renderAll();
  }
  if (target.id === "todayWeek") {
    state.ui.calendarWeekStart = startOfWeekISO();
    renderAll();
  }
  if (target.id === "nextWeek") {
    state.ui.calendarWeekStart = addDaysISO(state.ui.calendarWeekStart, 7);
    renderAll();
  }
  if (target.dataset.setAppointmentDate) {
    openAppointmentModal({
      date: target.dataset.setAppointmentDate,
      time: target.dataset.setAppointmentTime
    });
    return;
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeAppointmentModal();
});

$("#clientSelect").addEventListener("change", (event) => {
  if (!isTrainer()) return;
  state.ui.selectedClientId = event.target.value;
  renderAll();
});

$("#memberFilter").addEventListener("change", renderTrainerDashboard);

document.addEventListener("click", (event) => {
  const tab = event.target.closest("[data-auth-mode]");
  if (!tab) return;
  if (passwordSetupRequired && tab.dataset.authMode !== "set-password") return;
  showAuthPanel(tab.dataset.authMode);
});

document.addEventListener("submit", async (event) => {
  if (event.target?.id === "settingsAppointmentTypeForm") {
    event.preventDefault();
    if (!isTrainer()) return;
    const data = new FormData(event.target);
    appointmentTypes().push({
      id: `appt-type-${Date.now()}${Math.random().toString(16).slice(2)}`,
      name: String(data.get("name") || "").trim() || "Afspraaksoort",
      duration: data.get("duration") === "" ? "" : number(data.get("duration"), 0),
      price: data.get("price") === "" ? "" : number(data.get("price"), 0),
      category: String(data.get("category") || "").trim(),
      location: String(data.get("location") || "").trim(),
      capacity: 1,
      color: data.get("color") || "#c89312"
    });
    event.target.reset();
    await persistActionFeedback(null, "Afspraaktype toegevoegd");
    renderSettingsPage();
    renderAgenda();
    return;
  }
  if (event.target?.id !== "invoiceSettingsForm") return;
  event.preventDefault();
  if (!isTrainer()) return;
  const data = new FormData(event.target);
  const settings = invoiceSettings();
  [
    "businessName",
    "ownerName",
    "logoUrl",
    "email",
    "phone",
    "address",
    "postalCity",
    "country",
    "vatNumber",
    "chamberNumber",
    "iban",
    "note"
  ].forEach((key) => {
    settings[key] = String(data.get(key) || "").trim();
  });
  settings.vatPercent = number(data.get("vatPercent"), 0);
  settings.paymentTermDays = number(data.get("paymentTermDays"), 14);
  await persistActionFeedback("invoice-settings", "Factuurinstellingen opgeslagen");
});

$("#forgotPasswordForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const email = cleanEmail(new FormData(form).get("email"));
  const message = $("#forgotPasswordMessage");
  message.className = "login-message";

  if (!isOnlineMode()) {
    message.className = "login-message error";
    message.textContent = "Wachtwoord resetten werkt zodra Supabase in config.js is ingesteld.";
    return;
  }

  try {
    message.textContent = "Resetlink wordt verstuurd...";
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
      redirectTo: PASSWORD_RESET_REDIRECT_URL
    });
    if (error) throw error;
    message.className = "login-message ok";
    message.textContent = "E-mail verzonden. Open de link in je mail om een nieuw wachtwoord in te stellen.";
    form.reset();
  } catch (error) {
    message.className = "login-message error";
    message.textContent = window.FMZ_PUBLIC_AUTH.errorMessage(error);
  }
});

$("#setPasswordForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const password = String(data.get("password") || "");
  const passwordConfirm = String(data.get("passwordConfirm") || "");
  const message = $("#setPasswordMessage");
  message.className = "login-message";

  if (!isOnlineMode()) {
    message.className = "login-message error";
    message.textContent = "Wachtwoord instellen werkt zodra Supabase in config.js is ingesteld.";
    return;
  }
  if (password.length < 6) {
    message.className = "login-message error";
    message.textContent = "Gebruik minimaal 6 tekens voor je wachtwoord.";
    return;
  }
  if (password !== passwordConfirm) {
    message.className = "login-message error";
    message.textContent = "De wachtwoorden zijn niet gelijk.";
    return;
  }

  try {
    message.textContent = "Wachtwoord wordt opgeslagen...";
    const { error } = await supabaseClient.auth.updateUser({ password });
    if (error) throw error;
    message.className = "login-message ok";
    message.textContent = "Wachtwoord aangepast. Je wordt nu ingelogd...";
    form.reset();
    const setupContext = passwordSetupContext;
    finishPasswordSetup();
    await hydrateOnlineUser(setupContext === "invite" ? "client" : "");
  } catch (error) {
    message.className = "login-message error";
    message.textContent = `Wachtwoord aanpassen mislukt: ${error.message}`;
    passwordSetupRequired = true;
    renderRoleVisibility();
  }
});

$("#registerForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const role = data.get("role");
  const name = String(data.get("name")).trim();
  const email = String(data.get("email")).trim().toLowerCase();
  const password = String(data.get("password"));
  const remember = form.elements.remember?.checked ?? true;
  const message = $("#registerMessage");
  message.className = "login-message";

  if (password.length < 4) {
    message.textContent = "Gebruik minimaal 4 tekens voor je wachtwoord.";
    return;
  }

  setRememberPreference(remember, email, role);
  if (isOnlineMode()) {
    try {
      message.textContent = "Account wordt aangemaakt...";
      const { data: authData, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          data: { role, name },
          emailRedirectTo: APP_AUTH_REDIRECT_URL
        }
      });
      if (error) throw error;
      if (!authData.session) {
        message.className = "login-message ok";
        message.textContent = "Account aangemaakt. Controleer je e-mail om je account te bevestigen en log daarna in.";
        form.reset();
        updateRememberControls();
        return;
      }
      await hydrateOnlineUser(role, name);
      message.textContent = "";
      form.reset();
      updateRememberControls();
      return;
    } catch (error) {
      message.className = "login-message error";
      message.textContent = role === "client" && /uitnodiging|invite/i.test(error.message)
        ? "Geen gekoppelde uitnodiging gevonden. Vraag je trainer om je via e-mail toe te voegen."
        : error.message;
      return;
    }
  }

  if (role === "trainer") {
    if (state.trainerAccount?.email) {
      message.textContent = "Er bestaat al een traineraccount. Log daarmee in.";
      return;
    }
    state.trainerAccount = { name, email, password };
    message.textContent = "";
    loginAs("trainer", email, name);
    form.reset();
    return;
  }

  const existingClient = state.clients.find((item) => item.email === email);
  if (existingClient) {
    if (existingClient.registered) {
      message.textContent = "Dit lid is al geregistreerd. Log in met dit account.";
      return;
    }
    existingClient.name = name || existingClient.name;
    existingClient.password = password;
    existingClient.registered = true;
    message.textContent = "";
    loginAs("client", existingClient.email, existingClient.name);
    form.reset();
    return;
  }

  const profile = createClientProfile({ name, email, password, registered: true });
  state.clients.push(profile);
  message.textContent = "";
  loginAs("client", profile.email, profile.name);
  form.reset();
});

$("#loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const role = data.get("role");
  const email = String(data.get("email")).trim().toLowerCase();
  const password = String(data.get("password"));
  const remember = form.elements.remember?.checked ?? true;
  const message = $("#loginMessage");
  message.className = "login-message";

  setRememberPreference(remember, email, role);
  if (isOnlineMode()) {
    try {
      message.textContent = "Inloggen...";
      const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;
      window.FMZ_PUBLIC_AUTH.enterApp();
      await hydrateOnlineUser(role);
      message.textContent = "";
      form.reset();
      updateRememberControls();
      return;
    } catch (error) {
      message.className = "login-message error";
      message.textContent = window.FMZ_PUBLIC_AUTH.errorMessage(error);
      return;
    }
  }

  if (role === "trainer") {
    if (!state.trainerAccount?.email) {
      message.textContent = "Registreer eerst een traineraccount.";
      return;
    }
    if (email === state.trainerAccount.email && password === state.trainerAccount.password) {
      message.textContent = "";
      loginAs("trainer", email, state.trainerAccount.name);
      form.reset();
      return;
    }
  }

  if (role === "client") {
    const selected = state.clients.find((item) => item.registered && item.email === email && String(item.password) === password);
    if (selected) {
      message.textContent = "";
      loginAs("client", selected.email, selected.name);
      form.reset();
      return;
    }
  }

  message.textContent = "E-mail, wachtwoord of account type klopt niet.";
});

$("#logoutButton").addEventListener("click", async () => {
  if (isOnlineMode()) {
    await supabaseClient.auth.signOut();
    onlineProfile = null;
    onlineReady = false;
    onlineErrorMessage = "";
  }
  logout();
});

$("#clientForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  await addClient(event.currentTarget);
});

$("#goalForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const selected = client();
  const data = new FormData(event.currentTarget);
  selected.planSummary = data.get("planSummary") || "";
  selected.goal = data.get("goal") || "";
  selected.profile = selected.profile || defaultClientProfileData();
  Object.keys(defaultClientProfileData()).forEach((key) => {
    if (!event.currentTarget.elements[key]) return;
    const value = data.get(key);
    selected.profile[key] = ["age", "height", "currentWeight"].includes(key) && value !== "" ? number(value) : String(value || "").trim();
  });
  selected.startDate = data.get("startDate") || selected.startDate || todayISO();
  const profileName = `${selected.profile.firstName || ""} ${selected.profile.lastName || ""}`.trim();
  if (profileName) selected.name = profileName;
  Object.keys(DEFAULT_GOALS).forEach((key) => {
    if (!event.currentTarget.elements[key]) return;
    const value = data.get(key);
    selected.goals[key] = value === "" ? "" : number(value);
  });
  await persistActionFeedback(null, "Doelen opgeslagen");
  renderAll();
});

$("#trainingForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const selected = client();
  if (!hasSelectedClient(selected)) {
    alert("Voeg eerst een client toe.");
    return;
  }
  const match = exerciseLibraryMatch(data.get("exercise"));
    selected.trainingPlan.push({
      id: `training-${Date.now()}${Math.random().toString(16).slice(2)}`,
    day: data.get("day") || state.ui.trainingDay || "Maandag",
    exercise: data.get("exercise"),
    group: match?.group || "",
    equipment: match?.equipment || "",
    image: String(data.get("image") || "").trim() || match?.image || "",
    schemaName: "Trainingsschema",
    sets: number(data.get("sets")),
    reps: data.get("reps"),
    targetWeight: data.get("targetWeight") === "" ? "" : number(data.get("targetWeight")),
    tempo: data.get("tempo"),
    rest: data.get("rest"),
    actualSets: "",
    actualReps: "",
    actualWeight: "",
    notes: "",
    published: false
  });
  event.currentTarget.reset();
  $("#trainingFormDay").value = state.ui.trainingDay || "Maandag";
  saveState();
  renderAll();
});

$("#exerciseLibraryForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!isTrainer()) return;
  const data = new FormData(event.currentTarget);
  state.exerciseLibrary.unshift({
    id: `custom-ex-${Date.now()}${Math.random().toString(16).slice(2)}`,
    name: String(data.get("name") || "").trim() || "Eigen oefening",
    group: data.get("group") || "Overig",
    equipment: data.get("equipment") || "Eigen",
    image: String(data.get("image") || "").trim() || EXERCISE_IMAGE_FALLBACK
  });
  event.currentTarget.reset();
  renderAll();
});

$("#nutritionPlanForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const selected = client();
  if (!hasSelectedClient(selected)) {
    alert("Voeg eerst een client toe.");
    return;
  }
  selected.nutritionPlan.push({
    meal: data.get("meal"),
    mealType: normalizeMealType(data.get("mealType")),
    items: data.get("items"),
    kcal: number(data.get("kcal")),
    protein: number(data.get("protein")),
    carbs: number(data.get("carbs")),
    fat: number(data.get("fat")),
    schemaName: "Voedingsschema",
    status: "",
    alternative: "",
    published: false
  });
  state.ui.openNutritionMeal = normalizeMealType(data.get("mealType"));
  event.currentTarget.reset();
  saveState();
  renderAll();
});

$("#recipeForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  recipeOptions = generateRecipes({
    kcal: number(data.get("kcal")),
    protein: number(data.get("protein")),
    carbs: number(data.get("carbs")),
    fat: number(data.get("fat"))
  }, data.get("mealType"), data.get("style"));
  $("#recipeOutput").innerHTML = `
    <div class="recipe-output-head">
      <strong>${mealTypeLabel(data.get("mealType"))} opties</strong>
      <span>Doel per optie: ${fmt(number(data.get("kcal")))} kcal | ${fmt(number(data.get("protein")))}g eiwit | ${fmt(number(data.get("carbs")))}g kh | ${fmt(number(data.get("fat")))}g vet</span>
    </div>
    <div class="recipe-option-grid">
      ${recipeOptions.map((recipe, index) => `
        <div class="recipe-option-card">
          <div>
            <span class="recipe-style">${recipe.style.replace("-", " ")}</span>
            <strong>${recipe.name}</strong>
          </div>
          <ul class="ingredient-list">
            ${recipe.rows.map((item) => `<li><span>${item.name}</span><strong>${formatRecipeAmount(item.grams)}</strong></li>`).join("")}
          </ul>
          <p>${fmt(recipe.totals.kcal)} kcal | ${fmt(recipe.totals.protein)}g eiwit | ${fmt(recipe.totals.carbs)}g kh | ${fmt(recipe.totals.fat)}g vet</p>
          <button class="primary-btn" data-add-recipe-option="${index}" type="button">Kies voor voedingsplan</button>
        </div>
      `).join("")}
    </div>
  `;
});

$("#macroForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const product = productById(data.get("product"));
  const grams = number(data.get("grams"));
  if (!product || !grams) return;
  state.trainerCalc.push(foodEntryFromProduct(product, grams, "g", "Trainerberekening"));
  renderAll();
});

$("#financeRateForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!isTrainer()) return;
  const data = new FormData(event.currentTarget);
  financeRates().push({
    id: `rate-${Date.now()}${Math.random().toString(16).slice(2)}`,
    name: String(data.get("name") || "").trim() || "Tarief",
    amount: number(data.get("amount"), 0)
  });
  event.currentTarget.reset();
  renderAll();
});

$("#financeAdminForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isTrainer()) return;
  const data = new FormData(event.currentTarget);
  const date = data.get("date") || todayISO();
  const type = "invoice";
  const selectedClient = state.clients.find((item) => item.id === data.get("clientId"));
  const fallbackPackageAmount = type === "invoice" && selectedClient ? clientPackageAmount(selectedClient) : "";
  const description = String(data.get("description") || "").trim() || (selectedClient ? `Pakket: ${clientPackageLabel(selectedClient)}` : "Administratie item");
  financeAdminItems().push({
    id: `admin-${Date.now()}${Math.random().toString(16).slice(2)}`,
    type,
    clientId: data.get("clientId") || "",
    description,
    date,
    dueDate: data.get("dueDate") || addDaysISO(date, number(invoiceSettings().paymentTermDays, 14)),
    amount: data.get("amount") === "" ? fallbackPackageAmount : number(data.get("amount"), 0),
    status: data.get("status") === "paid" ? "paid" : "unpaid",
    invoiceNo: type === "invoice" ? nextInvoiceNumber() : ""
  });
  event.currentTarget.reset();
  const ok = await persistActionFeedback(null, "Factuur opgeslagen");
  if (!ok) alert("Factuur opslaan mislukt.");
});

$("#appointmentTypeForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isTrainer()) return;
  const data = new FormData(event.currentTarget);
  appointmentTypes().push({
    id: `appt-type-${Date.now()}${Math.random().toString(16).slice(2)}`,
    name: String(data.get("name") || "").trim() || "Afspraaksoort",
    duration: data.get("duration") === "" ? "" : number(data.get("duration"), 0),
    price: data.get("price") === "" ? "" : number(data.get("price"), 0),
    category: String(data.get("category") || "").trim(),
    location: String(data.get("location") || "").trim(),
    capacity: data.get("capacity") === "" ? "" : number(data.get("capacity"), 0),
    color: data.get("color") || "#c89312"
  });
  event.currentTarget.reset();
  event.currentTarget.elements.color.value = "#c89312";
  await persistActionFeedback(null, "Afspraaksoort toegevoegd");
});

$("#measurementForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const selected = client();
  if (!hasSelectedClient(selected)) {
    alert("Voeg eerst een client toe.");
    return;
  }
  selected.measurements.push({
    week: data.get("week"),
    weight: number(data.get("weight")),
    waist: number(data.get("waist")),
    chest: number(data.get("chest")),
    arm: number(data.get("arm")),
    leg: number(data.get("leg"))
  });
  event.currentTarget.reset();
  renderAll();
});

$("#appointmentForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const selected = state.clients.find((item) => item.id === data.get("clientId"));
  if (!selected) return;
  const rate = rateById(data.get("rateId"));
  const appointmentType = appointmentTypeById(data.get("appointmentTypeId"));
  const manualAmount = data.get("amount");
  const amount = manualAmount !== "" ? number(manualAmount) : "";
  const appointment = {
    id: `a${Date.now()}${Math.random().toString(16).slice(2)}`,
    date: data.get("date"),
    day: dayNameFromDate(data.get("date")),
    time: data.get("time"),
    appointmentTypeId: appointmentType?.id || "",
    type: String(data.get("type") || "").trim() || appointmentType?.name || "Afspraak",
    duration: appointmentType?.duration ?? "",
    color: appointmentType?.color || "#c89312",
    location: String(data.get("location") || "").trim() || appointmentType?.location || "",
    repeat: data.get("repeat") || "",
    rateId: rate?.id || "",
    rateName: rate?.name || "",
    amount,
    paymentStatus: "unpaid",
    adminItemSuppressed: false
  };
  selected.appointments.push(appointment);
  syncAppointmentAdminItem(selected, appointment);
  event.currentTarget.reset();
  closeAppointmentModal();
  const ok = await persistActionFeedback(null, "Afspraak ingepland");
  if (!ok) alert("Afspraak opslaan mislukt.");
});

$("#notificationPermission")?.addEventListener("click", async () => {
  if (!("Notification" in window)) {
    alert("Browsermeldingen zijn niet beschikbaar.");
    return;
  }
  await Notification.requestPermission();
  renderAll();
});

document.addEventListener("input", (event) => {
  const target = event.target;
  const selected = client();
  if (target.dataset.trainingLog) {
    const [index, key] = target.dataset.trainingLog.split(":");
    if (selected.trainingPlan[Number(index)]) {
      exerciseWeekLog(selected.trainingPlan[Number(index)])[key] = target.value;
      saveState();
    }
  }
  if (target.dataset.trainingPlan) {
    const [index, key] = target.dataset.trainingPlan.split(":");
    const exercise = selected.trainingPlan[Number(index)];
    if (exercise) exercise[key] = key === "sets" || key === "targetWeight" ? (target.value === "" ? "" : number(target.value)) : target.value;
    saveState();
  }
  if (target.id === "exerciseSearch") {
    state.ui.exerciseSearch = target.value;
    renderExerciseLibrary();
  }
  if (target.dataset.stepIndex) {
    weekArray(selected, "stepsByWeek", "value")[Number(target.dataset.stepIndex)].value = target.value;
  }
  if (target.dataset.weightIndex) {
    const weightEntries = progressWeekEntries(selected);
    weightEntries[Number(target.dataset.weightIndex)].value = target.value;
    selected.dailyWeight = weightEntries;
    saveState();
  }
  if (target.dataset.progress) {
    const [index, key] = target.dataset.progress.split(":");
    const weightEntries = progressWeekEntries(selected);
    weightEntries[Number(index)][key] = target.value;
    selected.dailyWeight = weightEntries;
    saveState();
  }
  if (target.dataset.wellbeing) {
    const [index, key] = target.dataset.wellbeing.split(":");
    weekArray(selected, "wellbeingByWeek", "energy", { stress: "", motivation: "", mood: "" })[Number(index)][key] = target.value;
    saveState();
  }
  if (target.dataset.sleep) {
    const [index, key] = target.dataset.sleep.split(":");
    weekArray(selected, "sleepByWeek", "hours", { quality: "", bed: "", wake: "" })[Number(index)][key] = target.value;
    saveState();
  }
  if (target.dataset.waterDayInput) {
    setWaterDay(selected, target.dataset.waterDayInput, target.value);
    saveState();
  }
  if (target.dataset.mealAlternative) {
    mealWeekLog(selected.nutritionPlan[Number(target.dataset.mealAlternative)]).alternative = target.value;
    saveState();
  }
});

document.addEventListener("change", async (event) => {
  const target = event.target;
  const selected = client();
  if (target.dataset.weightIndex) {
    const weightEntries = progressWeekEntries(selected);
    weightEntries[Number(target.dataset.weightIndex)].value = target.value;
    selected.dailyWeight = weightEntries;
    renderAll();
  }
  if (target.dataset.progress) {
    const [index, key] = target.dataset.progress.split(":");
    const weightEntries = progressWeekEntries(selected);
    weightEntries[Number(index)][key] = target.value;
    selected.dailyWeight = weightEntries;
    renderAll();
  }
  if (target.dataset.progressFile) {
    const [index, key] = target.dataset.progressFile.split(":");
    const file = target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert("Kies een afbeelding.");
      target.value = "";
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      alert("Deze foto is te groot. Kies een foto onder 12 MB zodat de app soepel blijft werken.");
      target.value = "";
      return;
    }
    try {
      const weightEntries = progressWeekEntries(selected);
      weightEntries[Number(index)][key] = await readImageFileAsDataURL(file);
      selected.dailyWeight = weightEntries;
      saveState();
      renderTrackersOverview();
      renderProgress();
      renderClientHome();
    } catch (error) {
      alert(`Foto opslaan mislukt: ${error.message}`);
    }
  }
  if (target.dataset.trainingPlan) {
    const [index, key] = target.dataset.trainingPlan.split(":");
    const exercise = selected.trainingPlan[Number(index)];
    if (exercise) exercise[key] = key === "sets" || key === "targetWeight" ? (target.value === "" ? "" : number(target.value)) : target.value;
    renderTraining();
  }
  if (target.id === "exerciseFilter") {
    state.ui.exerciseFilter = target.value;
    renderExerciseLibrary();
  }
  if (target.dataset.wellbeing) {
    const [index, key] = target.dataset.wellbeing.split(":");
    weekArray(selected, "wellbeingByWeek", "energy", { stress: "", motivation: "", mood: "" })[Number(index)][key] = target.value;
    renderAll();
  }
  if (target.dataset.sleep) {
    const [index, key] = target.dataset.sleep.split(":");
    weekArray(selected, "sleepByWeek", "hours", { quality: "", bed: "", wake: "" })[Number(index)][key] = target.value;
    renderSleep();
    renderTrackersOverview();
  }
  if (target.dataset.waterDayInput) {
    setWaterDay(selected, target.dataset.waterDayInput, target.value);
    renderWater();
    renderTrackersOverview();
  }
  if (target.dataset.trainingAttendance) {
    trainingAttendanceWeek(selected)[Number(target.dataset.trainingAttendance)].status = target.value;
    saveState();
  }
  if (target.dataset.financeRate) {
    const amountInput = document.querySelector(`[data-finance-amount="${target.dataset.financeRate}"]`);
    if (amountInput && !amountInput.value) amountInput.placeholder = "Handmatig bedrag";
  }
  if (target.id === "appointmentTypeSelect") {
    const type = appointmentTypeById(target.value);
    const form = $("#appointmentForm");
    if (type && form) {
      form.elements.location.value = type.location || "";
      form.elements.amount.value = "";
    }
  }
  if (target.id === "financeMonthFilter" || target.id === "adminMonthFilter") {
    state.ui.financeMonth = target.value || "";
    renderFinance();
    renderAdministration();
    saveState();
  }
  if (target.id === "financeClientFilter" || target.id === "adminClientFilter") {
    state.ui.financeClientId = target.value || "";
    renderSelectors();
    renderFinance();
    renderAdministration();
    saveState();
  }
  if (target.id === "financeAdminClient") {
    const selectedClient = state.clients.find((item) => item.id === target.value);
    const form = $("#financeAdminForm");
    if (selectedClient && form) {
      const packageText = clientPackageLabel(selectedClient);
      const packagePrice = clientPackageAmount(selectedClient);
      if (form.elements.description && (!form.elements.description.value || /^Pakket:/.test(form.elements.description.value))) {
        form.elements.description.value = packageText === "Geen pakket gekozen" ? "" : `Pakket: ${packageText}`;
      }
      if (form.elements.amount && packagePrice !== "" && !form.elements.amount.value) {
        form.elements.amount.value = packagePrice;
      }
    }
  }
  if (target.dataset.financePayment) {
    const [clientId, appointmentId] = target.dataset.financePayment.split(":");
    const selected = state.clients.find((item) => item.id === clientId);
    const appointment = findAppointment(clientId, appointmentId);
    if (appointment) {
      appointment.paymentStatus = target.value === "paid" ? "paid" : "unpaid";
      syncAppointmentAdminItem(selected, appointment);
      renderFinance();
      renderAdministration();
      saveState();
    }
  }
  if (target.dataset.adminStatus) {
    const item = financeAdminItems().find((entry) => entry.id === target.dataset.adminStatus);
    if (item) {
      item.status = target.value === "paid" ? "paid" : "unpaid";
      syncAppointmentFromAdminItem(item);
      renderFinance();
      saveState();
    }
  }
  if (target.dataset.mealStatus) {
    mealWeekLog(selected.nutritionPlan[Number(target.dataset.mealStatus)]).status = target.value;
    renderAll();
  }
  if (target.dataset.mealAlternative) {
    mealWeekLog(selected.nutritionPlan[Number(target.dataset.mealAlternative)]).alternative = target.value;
    renderAll();
  }
});

async function init() {
  window.FMZ_THEME?.apply();
  updateRememberControls();
  renderNav();
  renderAll();
  showView(currentView);
  if (isOnlineMode()) {
    try {
      const { data } = await supabaseClient.auth.getSession();
      const publicConfirmation = window.FMZ_PUBLIC_AUTH.handleLink(data?.session);
      if (!data?.session || publicConfirmation || ["invite", "recovery"].includes(INITIAL_AUTH_LINK_TYPE)) window.FMZ_THEME?.clear();
      if (data?.session && !publicConfirmation) {
        if (INITIAL_AUTH_LINK_TYPE === "recovery") {
          requirePasswordSetup("recovery");
        } else if (INITIAL_AUTH_LINK_TYPE === "invite") {
          requirePasswordSetup("invite");
        } else {
          await hydrateOnlineUser();
        }
      }
      supabaseClient.auth.onAuthStateChange(async (event, session) => {
        if (event === "PASSWORD_RECOVERY") {
          requirePasswordSetup("recovery");
          return;
        }
        if (event === "SIGNED_IN" && session && INITIAL_AUTH_LINK_TYPE === "invite" && !passwordSetupRequired) {
          try {
            requirePasswordSetup("invite");
          } catch (error) {
            const message = $("#setPasswordMessage");
            if (message) {
              message.className = "login-message error";
              message.textContent = window.FMZ_PUBLIC_AUTH.errorMessage(error);
            }
          }
          return;
        }
        if (event === "SIGNED_OUT" || !session) {
          onlineProfile = null;
          onlineReady = false;
          onlineErrorMessage = "";
        }
      });
    } catch (error) {
      if (!isLoggedIn()) window.FMZ_THEME?.clear();
      onlineErrorMessage = "Online fout";
      syncStatus("Online fout", "error");
      const message = $("#loginMessage");
      if (message && !isLoggedIn()) {
        message.className = "login-message error";
        message.textContent = window.FMZ_PUBLIC_AUTH.errorMessage(error);
      }
    }
  }
}

init();
