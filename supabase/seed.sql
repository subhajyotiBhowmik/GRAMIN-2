-- =========================================================
-- ONE VILLAGE ONE APP - SHIVAPUR VILLAGE REALISTIC SEED DATA
-- =========================================================

-- 1. Insert Village
INSERT INTO villages (id, name, district, state, country, pincode, latitude, longitude, description)
VALUES (
    'a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c8d',
    'Shivapur',
    'Pune',
    'Maharashtra',
    'India',
    '412205',
    18.3142,
    73.8643,
    'A progressive agricultural village with vibrant local trade, solar adoption, and active farming communities.'
) ON CONFLICT (id) DO NOTHING;

-- 2. Insert Categories
INSERT INTO product_categories (id, name, icon, description) VALUES
('vegetables', 'Fresh Vegetables', '🥦', 'Farm fresh vegetables harvested daily'),
('groceries', 'Groceries & Grains', '🌾', 'Wheat, rice, pulses, flours, and oils'),
('dairy', 'Milk & Dairy', '🥛', 'Pure cow and buffalo milk, curd, paneer'),
('farming', 'Farming & Seeds', '🌱', 'High-yield seeds, fertilizers, and bio-nutrients'),
('hardware', 'Hardware & Tools', '🔨', 'Pipes, switches, wires, pumps, and tools'),
('medicine', 'Pharmacy & Health', '💊', 'Medicines, first aid, baby care, and tonics')
ON CONFLICT (id) DO NOTHING;

INSERT INTO service_categories (id, name, icon, description) VALUES
('electrician', 'Electrician', '⚡', 'Wiring, motor rewinding, meter, lights'),
('plumber', 'Plumber & Borewell', '🔧', 'Motor repair, pipe fitting, borewell maintenance'),
('carpenter', 'Carpenter', '🪚', 'Door, window, wooden roof, furniture'),
('mechanic', 'Tractor & Bike Mechanic', '⚙️', 'Agri machinery, bike, tractor servicing'),
('doctor', 'Doctor & Clinic', '🩺', 'General health, child clinic, urgent care'),
('transport', 'Driver & Cargo Pickup', '🚜', 'Crop haulage, passenger autos, tempo'),
('mason', 'Mason & Construction', '🧱', 'Brickwork, plastering, cement flooring'),
('tailor', 'Tailor & Sewing', '🧵', 'Clothing stitching and alterations'),
('solar', 'Solar & Pump Tech', '☀️', 'Solar panel cleaning, pump inverter fixing')
ON CONFLICT (id) DO NOTHING;

-- 3. Insert Government Information
INSERT INTO government_information (id, title, description, category, source_name, source_url, content, eligibility, benefits, language, last_verified_at, is_active) VALUES
(
    'b2c3d4e5-f6a1-4b2c-9d3e-4f5a6b7c8d9e',
    'PM-KISAN Samman Nidhi (पीएम किसान योजना)',
    'Direct income support of ₹6,000 per year in 3 equal installments of ₹2,000 directly into farmer bank accounts.',
    'agriculture',
    'Ministry of Agriculture & Farmers Welfare, Govt of India',
    'https://pmkisan.gov.in',
    'All landholding farmer families with cultivable land in their names are eligible. Requires Aadhaar linkage and active bank account.',
    'Small and marginal farmer families holding cultivable land. Excludes institutional landholders and IT taxpayers.',
    '₹6,000 annually paid in 3 instalments (April-July, August-November, December-March).',
    'en',
    NOW(),
    TRUE
),
(
    'c3d4e5f6-a1b2-4c3d-ae4f-5a6b7c8d9e0f',
    'PM Fasal Bima Yojana - Crop Insurance (प्रधानमंत्री फसल बीमा)',
    'Comprehensive risk insurance covering yield losses due to natural non-preventable risks.',
    'agriculture',
    'Department of Agriculture, Cooperation & Farmers Welfare',
    'https://pmfby.gov.in',
    'Covers all food and oilseed crops. Farmers pay only 2% premium for Kharif crops and 1.5% for Rabi crops; balance paid by Government.',
    'All farmers growing notified crops in notified areas including sharecroppers and tenant farmers.',
    'Full insured amount reimbursement for localized calamities, post-harvest losses, and mid-season adversity.',
    'en',
    NOW(),
    TRUE
),
(
    'd4e5f6a1-b2c3-4d4e-bf5a-6b7c8d9e0f1a',
    'Ayushman Bharat PM-JAY (आयुष्मान भारत योजना)',
    'Free cashless health insurance cover of up to ₹5 Lakhs per family per year for secondary and tertiary hospitalization.',
    'healthcare',
    'National Health Authority, Govt of India',
    'https://pmjay.gov.in',
    'Covers 1,949 medical procedures, pre-hospitalization tests (3 days) and post-hospitalization medicine expenses (15 days).',
    'Rural families listed under SECC database based on deprivation criteria.',
    '₹5,00,000 cashless hospitalization per eligible family annually at all empanelled public and private hospitals.',
    'en',
    NOW(),
    TRUE
)
ON CONFLICT (id) DO NOTHING;

-- 4. Insert Emergency Contacts
INSERT INTO emergency_contacts (id, village_id, category, name, phone, location, is_verified) VALUES
('e5f6a1b2-c3d4-4e5f-a1b2-c3d4e5f6a1b2', 'a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c8d', 'ambulance', '108 National Emergency Ambulance (Shivapur Unit)', '108', 'Stationed at Primary Health Centre, Main Road', TRUE),
('f6a1b2c3-d4e5-4f6a-b2c3-d4e5f6a1b2c3', 'a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c8d', 'police', 'Shivapur Police Chowki & Helpline (112)', '112', 'Police Chowki, Near Bus Depot, Shivapur', TRUE),
('a2b3c4d5-e6f1-4a2b-8c3d-4e5f6a1b2c3d', 'a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c8d', 'hospital', 'Shivapur 24/7 Primary Health Centre (PHC)', '+91 2112 245012', 'PHC Campus, Near Gram Panchayat', TRUE),
('b3c4d5e6-f1a2-4b3c-9d4e-5f6a1b2c3d4e', 'a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c8d', 'sarpanch', 'Gram Panchayat Sarpanch Office', '+91 98230 99887', 'Gram Panchayat Bhavan, Shivapur', TRUE)
ON CONFLICT (id) DO NOTHING;
