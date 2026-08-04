-- ═══════════════════════════════════════════════════════════════════════════
-- FarmSphere AI — Seed Data
-- Run after schema.sql and rls-policies.sql
-- Contains: admin user placeholder, crop calendar templates, government schemes stubs
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────
-- Crop Calendar Templates (Kharif — India)
-- ─────────────────────────────────────────

INSERT INTO crop_calendar_templates (crop_type, region, season, tasks) VALUES
(
  'Tomato', 'all', 'kharif',
  '[
    {"day_offset": 0,  "title": "Land Preparation",     "description": "Plough the field 2-3 times. Apply basal dose of compost.", "type": "soil",       "category": "preparation"},
    {"day_offset": 7,  "title": "Nursery Sowing",       "description": "Sow seeds in nursery beds. Water gently.", "type": "sowing",      "category": "planting"},
    {"day_offset": 30, "title": "Transplanting",         "description": "Transplant seedlings at 60x45 cm spacing.", "type": "transplant",  "category": "planting"},
    {"day_offset": 45, "title": "First Fertilizer",      "description": "Apply nitrogen + phosphorus top dressing.", "type": "fertilizer",  "category": "nutrition"},
    {"day_offset": 60, "title": "Stake / Support",       "description": "Provide bamboo stakes for vine support.", "type": "support",     "category": "maintenance"},
    {"day_offset": 75, "title": "Pest Inspection",       "description": "Check for whitefly and leaf curl symptoms. Consult expert if found.", "type": "inspection",  "category": "health"},
    {"day_offset": 90, "title": "Harvest Begins",        "description": "Harvest when fruits turn red/ripe. Handle carefully.", "type": "harvest",     "category": "harvest"}
  ]'
),
(
  'Onion', 'all', 'rabi',
  '[
    {"day_offset": 0,  "title": "Field Preparation",    "description": "Deep ploughing and bed formation.", "type": "soil",      "category": "preparation"},
    {"day_offset": 7,  "title": "Seed Sowing (Nursery)", "description": "Sow seeds at 5g per sq meter in raised beds.", "type": "sowing",    "category": "planting"},
    {"day_offset": 45, "title": "Transplanting",         "description": "Transplant at 15x10 cm spacing in main field.", "type": "transplant", "category": "planting"},
    {"day_offset": 60, "title": "Irrigation",            "description": "Give light irrigation every 7-10 days.", "type": "irrigation", "category": "water"},
    {"day_offset": 90, "title": "Fertilizer Top Dress",  "description": "Apply potassium sulphate to improve bulb quality.", "type": "fertilizer", "category": "nutrition"},
    {"day_offset": 120, "title": "Stop Irrigation",     "description": "Stop irrigation 10 days before harvest.", "type": "irrigation", "category": "water"},
    {"day_offset": 130, "title": "Harvest",             "description": "Harvest when tops fall over. Cure in shade for 7 days.", "type": "harvest",    "category": "harvest"}
  ]'
),
(
  'Rice', 'all', 'kharif',
  '[
    {"day_offset": 0,  "title": "Nursery Preparation",  "description": "Prepare wet nursery beds. Soak seeds for 24h.", "type": "sowing",    "category": "preparation"},
    {"day_offset": 25, "title": "Main Field Puddling",  "description": "Puddle the field and level it for transplanting.", "type": "soil",      "category": "preparation"},
    {"day_offset": 30, "title": "Transplanting",         "description": "Transplant 25-day-old seedlings in rows.", "type": "transplant", "category": "planting"},
    {"day_offset": 40, "title": "Weed Control",          "description": "Hand weeding or apply herbicide.", "type": "weed",      "category": "maintenance"},
    {"day_offset": 55, "title": "Fertilizer",            "description": "Apply second dose of nitrogen (urea).", "type": "fertilizer", "category": "nutrition"},
    {"day_offset": 80, "title": "Pest Check",            "description": "Inspect for stem borer and brown plant hopper.", "type": "inspection", "category": "health"},
    {"day_offset": 105,"title": "Harvest",               "description": "Harvest when 85% of grains are golden yellow.", "type": "harvest",    "category": "harvest"}
  ]'
);

-- ─────────────────────────────────────────
-- Government Schemes (India — Placeholders)
-- ─────────────────────────────────────────

INSERT INTO government_schemes (title, description, eligibility, benefit_amount, applicable_states, applicable_crops, scheme_url, is_active) VALUES
(
  'PM-KISAN Samman Nidhi',
  'Direct income support of Rs. 6,000 per year to all landholding farmer families in three installments.',
  'All farmers with cultivable land. Excludes income tax payers and institutional land holders.',
  'Rs. 6,000 per year (3 installments of Rs. 2,000)',
  ARRAY['All States'],
  ARRAY['All Crops'],
  'https://pmkisan.gov.in',
  true
),
(
  'Pradhan Mantri Fasal Bima Yojana (PMFBY)',
  'Crop insurance scheme providing financial support to farmers suffering crop loss/damage due to unforeseen events.',
  'All farmers including sharecroppers and tenant farmers growing notified crops.',
  'Coverage up to sum insured; premium as low as 1.5% for Rabi, 2% for Kharif',
  ARRAY['All States'],
  ARRAY['Rice', 'Wheat', 'Cotton', 'Maize', 'Groundnut', 'Sugarcane'],
  'https://pmfby.gov.in',
  true
),
(
  'Kisan Credit Card (KCC)',
  'Provides farmers with affordable credit for agricultural needs including input purchases and maintenance.',
  'Farmers, sharecroppers, tenant farmers and SHGs involved in agriculture.',
  'Credit up to Rs. 3 lakh at 4% interest rate per annum',
  ARRAY['All States'],
  ARRAY['All Crops'],
  'https://www.nabard.org/content1.aspx?id=572',
  true
),
(
  'PM Krishi Sinchai Yojana (PMKSY)',
  'Ensures access to protective irrigation and expands cultivation area under assured irrigation.',
  'All farmers and farmer producer organizations.',
  'Subsidy on micro-irrigation systems (drip, sprinkler)',
  ARRAY['All States'],
  ARRAY['All Crops'],
  'https://pmksy.gov.in',
  true
),
(
  'Soil Health Card Scheme',
  'Provides soil health cards to farmers with crop-wise recommendations of nutrients and fertilizers.',
  'All farmers. Free of charge.',
  'Free soil testing and crop-wise nutrient recommendation report',
  ARRAY['All States'],
  ARRAY['All Crops'],
  'https://soilhealth.dac.gov.in',
  true
);
