// Content of the local demo data (BE-22), used by seed-demo.mjs and checked by directus/test/seed-demo.test.mjs.
// NOT verified food data.

// tr: { lang: [name, description|null] }. "en" is required (BR1: no publish without approved English).
// main: shown as main ingredients; other: listed; hidden: not obvious from the name -> ⚠ (BR4).
// Ingredient names must exist in directus/seed/ingredients.csv (run backend:seed first).
export const DISHES = {
  kimchiStew: {
    ko: "김치찌개",
    desc: "돼지고기와 김치를 넣은 찌개",
    spice: 2,
    tr: {
      en: ["Kimchi stew", "Stew with kimchi and pork"],
      vi: ["Canh kim chi", "Canh kim chi nấu thịt heo"],
      zh: ["泡菜汤", "猪肉泡菜汤"],
    },
    main: ["김치", "돼지고기", "두부"],
    other: ["대파"],
    hidden: ["멸치 육수"],
    allergens: ["pork", "soy", "shrimp"],
  },
  jeyuk: {
    ko: "제육볶음",
    desc: "매콤한 돼지고기 볶음",
    spice: 3,
    tr: {
      en: ["Spicy stir-fried pork", "Pork stir-fried in chili paste"],
      vi: ["Thịt heo xào cay", "Thịt heo xào sốt ớt"],
      zh: ["辣炒猪肉", null],
    },
    main: ["돼지고기", "양파"],
    other: ["대파", "마늘"],
    hidden: ["고추장", "간장"],
    allergens: ["pork", "soy", "wheat"],
  },
  bibimbap: {
    ko: "비빔밥",
    desc: "나물과 계란을 올린 밥",
    spice: 1,
    tr: {
      en: ["Bibimbap", "Rice with vegetables and a fried egg"],
      vi: ["Cơm trộn", "Cơm trộn rau và trứng"],
      zh: ["拌饭", null],
    },
    main: ["쌀", "시금치", "콩나물", "당근", "계란"],
    other: ["참기름"],
    hidden: ["고추장"],
    allergens: ["egg", "soy", "wheat"],
  },
  doenjang: {
    ko: "된장찌개",
    desc: "두부와 채소를 넣은 된장찌개",
    spice: 0,
    tr: {
      en: ["Soybean paste stew", "Tofu and vegetables in soybean paste"],
      vi: ["Canh tương đậu", "Canh tương đậu với đậu phụ và rau"],
      zh: ["大酱汤", null],
    },
    main: ["된장", "두부", "애호박", "감자"],
    other: ["양파"],
    hidden: ["멸치 육수"],
    allergens: ["soy"],
  },
  donkatsu: {
    ko: "돈가스",
    desc: "돼지고기 튀김과 소스",
    spice: 0,
    tr: {
      en: ["Pork cutlet", "Breaded fried pork with sauce"],
      vi: ["Thịt heo chiên xù", "Thịt heo chiên xù với sốt"],
      zh: ["炸猪排", null],
    },
    main: ["돼지고기", "밀가루", "계란"],
    hidden: ["돈가스 소스"],
    allergens: ["pork", "wheat", "egg", "milk", "soy"],
  },
  curry: {
    ko: "치킨카레라이스",
    desc: "닭고기 카레와 밥",
    spice: 1,
    tr: { en: ["Chicken curry rice", null], vi: ["Cơm cà ri gà", null], zh: ["鸡肉咖喱饭", null] },
    main: ["닭고기", "감자", "당근", "양파", "쌀"],
    hidden: ["카레 루"],
    allergens: ["chicken", "wheat", "milk"],
  },
  tteokbokki: {
    ko: "떡볶이",
    desc: "매운 떡과 어묵",
    spice: 3,
    tr: {
      en: ["Spicy rice cakes", "Rice cakes and fish cakes in chili sauce"],
      vi: ["Bánh gạo cay", "Bánh gạo và chả cá sốt cay"],
      zh: ["炒年糕", null],
    },
    main: ["떡", "어묵"],
    other: ["대파"],
    hidden: ["고추장", "멸치 육수"],
    allergens: ["wheat", "soy"],
  },
  miyeok: {
    ko: "소고기미역국",
    desc: "소고기를 넣은 미역국",
    spice: 0,
    tr: {
      en: ["Seaweed soup with beef", null],
      vi: ["Canh rong biển thịt bò", null],
      zh: ["牛肉海带汤", null],
    },
    main: ["미역", "소고기"],
    other: ["마늘", "참기름"],
    hidden: ["간장"],
    allergens: ["beef", "soy"],
  },
  spinach: {
    ko: "시금치나물",
    desc: "참기름으로 무친 시금치",
    spice: 0,
    tr: {
      en: ["Seasoned spinach", "Spinach with sesame oil and garlic"],
      vi: ["Rau chân vịt trộn", "Rau chân vịt trộn dầu mè và tỏi"],
      zh: ["凉拌菠菜", null],
    },
    main: ["시금치"],
    other: ["참기름", "마늘"],
    allergens: [],
  },
  // English only: other languages fall back to English (BR2).
  japchae: {
    ko: "잡채",
    desc: "당면과 채소 볶음",
    spice: 0,
    tr: { en: ["Glass noodles with vegetables", "Stir-fried sweet potato noodles"] },
    main: ["당면", "시금치", "당근", "양파"],
    other: ["참기름"],
    hidden: ["간장"],
    allergens: ["soy", "wheat"],
  },
  // No verification date: the app must show "Not verified", never OK (BR3).
  tofu: {
    ko: "두부조림",
    desc: "간장 양념 두부조림",
    spice: 1,
    noVerifiedDate: true,
    tr: {
      en: ["Braised tofu", "Tofu braised in soy sauce"],
      vi: ["Đậu phụ kho", "Đậu phụ kho xì dầu"],
      zh: ["酱烧豆腐", null],
    },
    main: ["두부"],
    other: ["대파"],
    hidden: ["간장"],
    allergens: ["soy"],
  },
};

// price null = included side dish (no price shown)
export const CAFETERIAS = [
  {
    code: "main-hall",
    ko: "학생회관 식당",
    en: "Student Union Cafeteria",
    vi: "Căn tin Hội sinh viên",
    hours: { lunch: "11:30-13:30", dinner: "17:00-18:30" },
    corners: {
      korean: ["한식", "Korean", "Món Hàn"],
      special: ["일품", "Special", "Món đặc biệt"],
      snack: ["분식", "Snacks", "Món ăn vặt"],
    },
    menus: {
      lunch: [
        ["korean", "kimchiStew", 5000],
        ["korean", "doenjang", 5000],
        ["korean", "spinach", null],
        ["korean", "tofu", null],
        ["special", "donkatsu", 6000],
        ["special", "bibimbap", 5500],
        ["snack", "tteokbokki", 4000],
        ["snack", "japchae", 4500],
      ],
      dinner: [
        ["korean", "jeyuk", 5500],
        ["korean", "miyeok", null],
        ["korean", "spinach", null],
        ["special", "curry", 5500],
      ],
    },
  },
  {
    code: "dorm",
    ko: "기숙사 식당",
    en: "Dormitory Cafeteria",
    vi: "Căn tin Ký túc xá",
    hours: { lunch: "11:30-13:30", dinner: "17:30-19:00" },
    corners: { set: ["백반", "Set meal", "Cơm phần"] },
    menus: {
      lunch: [
        ["set", "jeyuk", 4500],
        ["set", "miyeok", null],
        ["set", "japchae", null],
      ],
      dinner: [
        ["set", "curry", 4500],
        ["set", "doenjang", null],
      ],
    },
  },
];
