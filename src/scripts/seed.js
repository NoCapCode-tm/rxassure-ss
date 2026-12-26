import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Admin from '../models/Admin.js';
import Store from '../models/Store.js';
import MedicineStock from '../models/MedicineStock.js';

const RETAIL_MEDICINES = [
  {
    brandName: 'Augmentin 625 Duo Tablet',
    genericName: 'Amoxycillin (500mg) + Clavulanic Acid (125mg)',
    manufacturer: 'GlaxoSmithKline Pharmaceuticals',
    category: 'Antibiotics',
    isGeneric: false,
    packSize: 'Strip of 10 Tablets',
    inStock: true,
    availability: 'In Stock',
    mrp: 223.85,
  },
  {
    brandName: 'Dolo 650 Tablet',
    genericName: 'Paracetamol (650mg)',
    manufacturer: 'Micro Labs Ltd',
    category: 'Analgesics & Fever',
    isGeneric: false,
    packSize: 'Strip of 15 Tablets',
    inStock: true,
    availability: 'In Stock',
    mrp: 33.75,
  },
  {
    brandName: 'Pan-D Capsule PR',
    genericName: 'Pantoprazole (40mg) + Domperidone (30mg SR)',
    manufacturer: 'Alkem Laboratories',
    category: 'Gastro Care',
    isGeneric: false,
    packSize: 'Strip of 15 Capsules',
    inStock: true,
    availability: 'In Stock',
    mrp: 210.0,
  },
  {
    brandName: 'Telma 40 Tablet',
    genericName: 'Telmisartan (40mg)',
    manufacturer: 'Glenmark Pharmaceuticals',
    category: 'Cardiac Care',
    isGeneric: false,
    packSize: 'Strip of 15 Tablets',
    inStock: true,
    availability: 'In Stock',
    mrp: 186.5,
  },
  {
    brandName: 'Glycomet-GP 2 Tablet',
    genericName: 'Glimepiride (2mg) + Metformin (500mg SR)',
    manufacturer: 'USV Pvt Ltd',
    category: 'Diabetes Care',
    isGeneric: false,
    packSize: 'Strip of 15 Tablets',
    inStock: true,
    availability: 'In Stock',
    mrp: 214.0,
  },
  {
    brandName: 'Azithral 500 Tablet',
    genericName: 'Azithromycin (500mg)',
    manufacturer: 'Alembic Pharmaceuticals',
    category: 'Antibiotics',
    isGeneric: false,
    packSize: 'Strip of 5 Tablets',
    inStock: true,
    availability: 'In Stock',
    mrp: 119.5,
  },
  {
    brandName: 'Montair LC Tablet',
    genericName: 'Montelukast (10mg) + Levocetirizine (5mg)',
    manufacturer: 'Cipla Ltd',
    category: 'Respiratory',
    isGeneric: false,
    packSize: 'Strip of 15 Tablets',
    inStock: true,
    availability: 'In Stock',
    mrp: 312.0,
  },
  {
    brandName: 'Ecosprin 75 Tablet',
    genericName: 'Aspirin (75mg Gastro-Resistant)',
    manufacturer: 'USV Pvt Ltd',
    category: 'Cardiac Care',
    isGeneric: false,
    packSize: 'Strip of 14 Tablets',
    inStock: true,
    availability: 'In Stock',
    mrp: 5.48,
  },
  {
    brandName: 'Shelcal 500 Tablet',
    genericName: 'Calcium (500mg) + Vitamin D3 (250 IU)',
    manufacturer: 'Torrent Pharmaceuticals',
    category: 'Supplements',
    isGeneric: false,
    packSize: 'Strip of 15 Tablets',
    inStock: true,
    availability: 'In Stock',
    mrp: 144.3,
  },
  {
    brandName: 'Atorva 10 Tablet',
    genericName: 'Atorvastatin (10mg)',
    manufacturer: 'Zydus Lifesciences',
    category: 'Cardiac Care',
    isGeneric: false,
    packSize: 'Strip of 15 Tablets',
    inStock: true,
    availability: 'In Stock',
    mrp: 108.4,
  },
  {
    brandName: 'Thyronorm 50mcg Tablet',
    genericName: 'Thyroxine Sodium (50mcg)',
    manufacturer: 'Abbott India',
    category: 'Endocrine',
    isGeneric: false,
    packSize: 'Bottle of 120 Tablets',
    inStock: true,
    availability: 'In Stock',
    mrp: 196.2,
  },
  {
    brandName: 'Lantus SoloStar 100 IU/ml Pen',
    genericName: 'Insulin Glargine (100 IU/ml)',
    manufacturer: 'Sanofi India',
    category: 'Diabetes Care',
    isGeneric: false,
    packSize: '1 Prefilled Pen (3ml)',
    inStock: true,
    availability: 'Limited Stock',
    mrp: 635.0,
  },
  {
    brandName: 'Paracetamol IP 500mg (Jan Aushadhi)',
    genericName: 'Paracetamol (500mg)',
    manufacturer: 'BPPI / Jan Aushadhi',
    category: 'Analgesics & Fever',
    isGeneric: true,
    packSize: 'Strip of 10 Tablets',
    inStock: true,
    availability: 'In Stock',
    mrp: 9.0,
  },
  {
    brandName: 'Metformin Hydrochloride 500mg SR',
    genericName: 'Metformin (500mg Sustained Release)',
    manufacturer: 'Zeelab Pharmacy Generic',
    category: 'Diabetes Care',
    isGeneric: true,
    packSize: 'Strip of 10 Tablets',
    inStock: true,
    availability: 'In Stock',
    mrp: 14.5,
  },
  {
    brandName: 'Allegra 120mg Tablet',
    genericName: 'Fexofenadine (120mg)',
    manufacturer: 'Sanofi India',
    category: 'Respiratory',
    isGeneric: false,
    packSize: 'Strip of 10 Tablets',
    inStock: true,
    availability: 'In Stock',
    mrp: 229.6,
  },
];

const HOSPITAL_MEDICINES = [
  {
    brandName: 'Meronem 1g Injection',
    genericName: 'Meropenem (1000mg IV)',
    manufacturer: 'AstraZeneca Pharma India',
    category: 'Critical Care IV',
    isGeneric: false,
    packSize: '1 Vial (1g)',
    inStock: true,
    availability: 'In Stock',
    ptr: 1840.0,
    ptc: 2495.0,
  },
  {
    brandName: 'Monocef 1g Injection',
    genericName: 'Ceftriaxone Sodium (1g)',
    manufacturer: 'Aristo Pharmaceuticals',
    category: 'Antibiotics IV',
    isGeneric: false,
    packSize: '1 Vial + Sterile Water',
    inStock: true,
    availability: 'In Stock',
    ptr: 42.6,
    ptc: 64.95,
  },
  {
    brandName: 'Clexane 40mg/0.4ml PFS',
    genericName: 'Enoxaparin Sodium (40mg)',
    manufacturer: 'Sanofi India',
    category: 'Cardiac & Anticoagulant',
    isGeneric: false,
    packSize: '1 Prefilled Syringe',
    inStock: true,
    availability: 'In Stock',
    ptr: 312.5,
    ptc: 425.0,
  },
  {
    brandName: 'Piptaz 4.5g Injection',
    genericName: 'Piperacillin (4g) + Tazobactam (0.5g)',
    manufacturer: 'Cipla Ltd',
    category: 'Critical Care IV',
    isGeneric: false,
    packSize: '1 Vial (4.5g)',
    inStock: true,
    availability: 'In Stock',
    ptr: 348.0,
    ptc: 512.0,
  },
  {
    brandName: 'Human Actrapid 40 IU/ml',
    genericName: 'Insulin Human Soluble (40 IU/ml)',
    manufacturer: 'Novo Nordisk India',
    category: 'Diabetes Care',
    isGeneric: false,
    packSize: '10ml Vial',
    inStock: true,
    availability: 'In Stock',
    ptr: 118.0,
    ptc: 158.4,
  },
  {
    brandName: 'Pantocid IV 40mg',
    genericName: 'Pantoprazole Sodium (40mg IV)',
    manufacturer: 'Sun Pharmaceutical Ind.',
    category: 'Gastro Care',
    isGeneric: false,
    packSize: '1 Vial',
    inStock: true,
    availability: 'In Stock',
    ptr: 34.2,
    ptc: 54.5,
  },
  {
    brandName: 'Paracetamol IV 100ml Infusion',
    genericName: 'Paracetamol (1000mg / 100ml)',
    manufacturer: 'Otsuka Pharmaceutical',
    category: 'Analgesics IV',
    isGeneric: true,
    packSize: '100ml Glass Bottle',
    inStock: true,
    availability: 'In Stock',
    ptr: 96.0,
    ptc: 175.0,
  },
  {
    brandName: 'Augmentin 1.2g IV Injection',
    genericName: 'Amoxycillin (1000mg) + Clavulanic Acid (200mg)',
    manufacturer: 'GlaxoSmithKline Pharmaceuticals',
    category: 'Antibiotics IV',
    isGeneric: false,
    packSize: '1 Vial (1.2g)',
    inStock: true,
    availability: 'In Stock',
    ptr: 104.5,
    ptc: 148.2,
  },
  {
    brandName: 'Noradrenaline 2mg/2ml Ampoule',
    genericName: 'Norepinephrine Bitartrate (2mg)',
    manufacturer: 'Neon Laboratories',
    category: 'ICU Emergency',
    isGeneric: true,
    packSize: '2ml Ampoule',
    inStock: true,
    availability: 'In Stock',
    ptr: 29.8,
    ptc: 52.0,
  },
  {
    brandName: 'Alburel 20% Solution 100ml',
    genericName: 'Human Albumin (20% w/v)',
    manufacturer: 'Reliance Life Sciences',
    category: 'Critical Care IV',
    isGeneric: false,
    packSize: '100ml Vial',
    inStock: true,
    availability: 'Limited Stock',
    ptr: 3650.0,
    ptc: 4950.0,
  },
  {
    brandName: 'Emset 2mg/ml Injection',
    genericName: 'Ondansetron (4mg / 2ml)',
    manufacturer: 'Cipla Ltd',
    category: 'Gastro Care',
    isGeneric: false,
    packSize: '2ml Ampoule',
    inStock: true,
    availability: 'In Stock',
    ptr: 9.4,
    ptc: 14.2,
  },
  {
    brandName: 'Atropine Sulphate 0.6mg/ml',
    genericName: 'Atropine Sulphate IP (0.6mg)',
    manufacturer: 'Samarth Life Sciences',
    category: 'ICU Emergency',
    isGeneric: true,
    packSize: '1ml Ampoule',
    inStock: true,
    availability: 'In Stock',
    ptr: 4.8,
    ptc: 9.1,
  },
  {
    brandName: 'Levofloxacin 500mg/100ml IV',
    genericName: 'Levofloxacin Hemihydrate (500mg)',
    manufacturer: 'Alembic Pharmaceuticals',
    category: 'Antibiotics IV',
    isGeneric: true,
    packSize: '100ml Infusion Bag',
    inStock: true,
    availability: 'In Stock',
    ptr: 41.0,
    ptc: 89.0,
  },
  {
    brandName: 'Azithromycin 500mg Tablet IP',
    genericName: 'Azithromycin (500mg)',
    manufacturer: 'Hetero Healthcare Generic',
    category: 'Oral Formulary',
    isGeneric: true,
    packSize: 'Strip of 5 Tablets',
    inStock: true,
    availability: 'In Stock',
    ptr: 32.5,
    ptc: 78.0,
  },
  {
    brandName: 'Amlodipine 5mg Tablet IP',
    genericName: 'Amlodipine Besylate (5mg)',
    manufacturer: 'Cadila Generic',
    category: 'Cardiac & Anticoagulant',
    isGeneric: true,
    packSize: 'Strip of 14 Tablets',
    inStock: true,
    availability: 'In Stock',
    ptr: 8.2,
    ptc: 24.0,
  },
];

async function seedAdmin() {
  const email = String(
    process.env.SUPERADMIN_EMAIL || 'admin@rxassure.store',
  )
    .trim()
    .toLowerCase();
  const password = String(process.env.SUPERADMIN_PASSWORD || 'ChangeMe@2026!');

  const passwordHash = await Admin.hashPassword(password);

  const admin = await Admin.findOneAndUpdate(
    { email },
    {
      $set: {
        email,
        passwordHash,
        name: 'RxAssure Superadmin',
        role: 'superadmin',
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  console.log(`[seed] Superadmin ready: ${admin.email}`);
}

async function seedStoreWithStock(storePayload, medicines) {
  const now = new Date();
  const store = await Store.findOneAndUpdate(
    {
      stateCode: storePayload.stateCode,
      city: storePayload.city,
      storeSlug: storePayload.storeSlug,
    },
    {
      $set: {
        ...storePayload,
        lastStockUpdatedAt: now,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  await MedicineStock.deleteMany({ storeId: store._id });
  const stockDocs = medicines.map((med) => ({
    ...med,
    storeId: store._id,
    updatedAt: now,
  }));
  await MedicineStock.insertMany(stockDocs);

  console.log(
    `[seed] Store "${store.storeName}" (/${store.city}/${store.storeSlug}) seeded with ${stockDocs.length} medicines.`,
  );
}

async function runSeed() {
  await connectDB();
  await seedAdmin();

  await seedStoreWithStock(
    {
      storeType: 'retail',
      storeName: 'Sharma Medical & Surgical Store',
      stateCode: 'up',
      city: 'agra',
      cityDisplay: 'Agra',
      locality: 'Sanjay Place',
      storeSlug: 'demo-sharma-medical',
      slugLocked: true,
      address:
        'Shop No. 12, Ground Floor, Block 42, Sanjay Place, Agra, Uttar Pradesh 282002',
      postalCode: '282002',
      coordinates: { lat: 27.1983, lng: 78.0061 },
      registeredMobile: '9876543210',
      timings: '08:30 AM – 10:30 PM (Open Daily)',
      establishedYear: '2011',
      gstNumber: '09ABCDE1234F1Z5',
      drugLicenseNumber: 'UP-AG-20-123456 / 21-123457',
      drugLicenseForm20: 'UP-AG-20-123456',
      drugLicenseForm21: 'UP-AG-21-123457',
      licenseHolderName: 'Rajesh Sharma',
      licenseIssuedBy: 'Licensing Authority, FSDA Agra Division',
      licenseValidTill: new Date('2029-12-31'),
      pharmacistName: 'Amit Verma, B.Pharm',
      pharmacistQualification: 'B.Pharm — AKTU',
      pharmacistRegNumber: 'UPPC-45678',
      pharmacistPhotoUrl:
        'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=500&q=85',
      ownerImageUrl:
        'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=500&q=85',
      storeImageUrl:
        'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?auto=format&fit=crop&w=1200&q=85',
      templateId: 'classic-medical',
      colorTheme: 'clinical-emerald',
      isActive: true,
    },
    RETAIL_MEDICINES,
  );

  await seedStoreWithStock(
    {
      storeType: 'hospital',
      storeName: 'Agra Multi-Specialty Hospital Pharmacy',
      stateCode: 'up',
      city: 'agra',
      cityDisplay: 'Agra',
      locality: 'Delhi Gate',
      storeSlug: 'demo-agra-hospital',
      slugLocked: true,
      address:
        'Ground Floor, Clinical Block-A, Delhi Gate, Agra, Uttar Pradesh 282002',
      postalCode: '282002',
      coordinates: { lat: 27.1895, lng: 78.0085 },
      registeredMobile: '9837011223',
      timings: '24×7 Emergency & Inpatient Formulary',
      establishedYear: '2016',
      gstNumber: '09AAACP4512K1Z2',
      drugLicenseNumber: 'UP-AG-20F-889120 / 21F-889121',
      drugLicenseForm20: 'UP-AG-20F-889120',
      drugLicenseForm21: 'UP-AG-21F-889121',
      licenseHolderName: 'Dr. S. K. Agarwal',
      licenseIssuedBy: 'Licensing Authority, FSDA Agra Division',
      licenseValidTill: new Date('2030-03-31'),
      pharmacistName: 'Priya Kulshrestha, M.Pharm',
      pharmacistQualification: 'M.Pharm (Clinical Pharmacy Practice)',
      pharmacistRegNumber: 'UPPC-61204',
      pharmacistPhotoUrl:
        'https://images.unsplash.com/photo-1659353888906-adb3e0041693?auto=format&fit=crop&w=500&q=85',
      ownerImageUrl:
        'https://images.unsplash.com/photo-1659353888906-adb3e0041693?auto=format&fit=crop&w=500&q=85',
      storeImageUrl:
        'https://images.unsplash.com/photo-1576602976047-174e57a47881?auto=format&fit=crop&w=1200&q=85',
      templateId: 'hospital-clinical',
      colorTheme: 'trust-navy',
      isActive: true,
    },
    HOSPITAL_MEDICINES,
  );

  console.log('[seed] Completed successfully.');
}

runSeed()
  .catch((err) => {
    console.error('[seed] Failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
