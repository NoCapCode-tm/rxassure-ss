import { after, before, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { PassThrough } from 'node:stream';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_super_secret_key_for_rxassure_api_tests_123456';
process.env.JWT_EXPIRES_IN = '1h';
process.env.CORS_ORIGINS =
  'https://ctrl.rxassure.store,https://up.rxassure.store,http://localhost:5173';
process.env.PUBLIC_STOREFRONT_BASE_URL = 'https://up.rxassure.store';

const { createApp } = await import('../src/server.js');
const { normalizeMongoUri } = await import('../src/config/db.js');
const { default: Admin } = await import('../src/models/Admin.js');
const { default: Store } = await import('../src/models/Store.js');
const { default: MedicineStock } = await import('../src/models/MedicineStock.js');
const { default: DraftRequest } = await import('../src/models/DraftRequest.js');
const { default: Enquiry } = await import('../src/models/Enquiry.js');
const {
  slugify,
  isValidHttpUrl,
  splitDrugLicenseForms,
  resolveStorefrontTheme,
  serializePublicStockItem,
} = await import('../src/utils/storeHelpers.js');

/**
 * In-memory HTTP dispatcher for Express app so tests run deterministically
 * without opening local TCP sockets.
 */
async function invokeApp(app, path, { method = 'GET', headers = {}, body } = {}) {
  const normalizedHeaders = {};
  for (const [key, val] of Object.entries(headers)) {
    normalizedHeaders[key.toLowerCase()] = val;
  }

  let rawBody = null;
  if (body instanceof FormData) {
    const tempReq = new Request('http://localhost', { method, body });
    normalizedHeaders['content-type'] = tempReq.headers.get('content-type');
    rawBody = Buffer.from(await tempReq.arrayBuffer());
    normalizedHeaders['content-length'] = String(rawBody.length);
  } else if (typeof body === 'string') {
    rawBody = Buffer.from(body, 'utf8');
    if (!normalizedHeaders['content-length']) {
      normalizedHeaders['content-length'] = String(rawBody.length);
    }
  } else if (Buffer.isBuffer(body)) {
    rawBody = body;
  }

  const socket = new PassThrough();
  socket.remoteAddress = '127.0.0.1';
  socket.setTimeout = () => {};

  const req = new http.IncomingMessage(socket);
  req.method = method.toUpperCase();
  req.url = path;
  req.headers = normalizedHeaders;

  if (rawBody) {
    req.push(rawBody);
  }
  req.push(null);

  const res = new http.ServerResponse(req);
  const chunks = [];
  const originalWrite = res.write.bind(res);
  const originalEnd = res.end.bind(res);

  return new Promise((resolve, reject) => {
    res.write = (chunk, encoding, cb) => {
      if (chunk) {
        chunks.push(
          Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'),
        );
      }
      return originalWrite(chunk, encoding, cb);
    };

    res.end = (chunk, encoding, cb) => {
      if (chunk && typeof chunk !== 'function') {
        chunks.push(
          Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'),
        );
      }
      const result = originalEnd(chunk, encoding, cb);
      const textBody = Buffer.concat(chunks).toString('utf8');
      resolve({
        status: res.statusCode,
        headers: {
          get(name) {
            const val = res.getHeader(name.toLowerCase());
            return Array.isArray(val) ? val.join(', ') : val ?? null;
          },
        },
        text: async () => textBody,
        json: async () => (textBody ? JSON.parse(textBody) : null),
      });
      return result;
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
    });
  });
}

describe('storeHelpers unit tests', () => {
  it('slugify normalizes names and symbols cleanly', () => {
    assert.equal(
      slugify('Sharma Medical & Surgical Store'),
      'sharma-medical-and-surgical-store',
    );
    assert.equal(slugify('  Agra / Sanjay Place  '), 'agra-sanjay-place');
  });

  it('isValidHttpUrl rejects Base64 data URIs and invalid URLs', () => {
    assert.equal(isValidHttpUrl('data:image/png;base64,iVBORw0KGgo='), false);
    assert.equal(
      isValidHttpUrl('https://res.cloudinary.com/demo/image/upload/v1/p.jpg'),
      true,
    );
    assert.equal(isValidHttpUrl('ftp://example.com/file.jpg'), false);
  });

  it('splitDrugLicenseForms handles combined and full slash licences properly', () => {
    assert.deepEqual(
      splitDrugLicenseForms({ drugLicenseNumber: 'UP-AG-20-123456 / 21-123457' }),
      { form20: 'UP-AG-20-123456', form21: '21-123457' },
    );
    assert.deepEqual(
      splitDrugLicenseForms({ drugLicenseNumber: 'UP/AGR/20/2024/004812' }),
      { form20: 'UP/AGR/20/2024/004812', form21: 'UP/AGR/20/2024/004812' },
    );
  });

  it('resolveStorefrontTheme maps ctrl theme aliases to up.rxassure.store themes', () => {
    assert.equal(resolveStorefrontTheme('emerald'), 'clinical-emerald');
    assert.equal(resolveStorefrontTheme('royal-blue'), 'trust-navy');
    assert.equal(
      resolveStorefrontTheme('clinical-emerald'),
      'clinical-emerald',
    );
  });

  it('serializePublicStockItem strictly omits ptr/ptc for retail and exposes them for hospital', () => {
    const rawItem = {
      _id: new mongoose.Types.ObjectId(),
      brandName: 'Dolo 650',
      genericName: 'Paracetamol 650mg',
      manufacturer: 'Micro Labs',
      inStock: true,
      mrp: 33.75,
      ptr: 21.5,
      ptc: 33.75,
    };

    const retailSerialized = serializePublicStockItem(rawItem, 'retail');
    assert.equal('ptr' in retailSerialized, false);
    assert.equal('ptc' in retailSerialized, false);
    assert.equal(retailSerialized.mrp, 33.75);

    const hospitalSerialized = serializePublicStockItem(rawItem, 'hospital');
    assert.equal(hospitalSerialized.ptr, 21.5);
    assert.equal(hospitalSerialized.ptc, 33.75);
    assert.equal('mrp' in hospitalSerialized, false);
  });

  it('normalizeMongoUri percent-encodes unescaped @ and / in credentials idempotently', () => {
    assert.equal(
      normalizeMongoUri('mongodb+srv://user:p@ss@cluster0.example.mongodb.net/'),
      'mongodb+srv://user:p%40ss@cluster0.example.mongodb.net/',
    );
    assert.equal(
      normalizeMongoUri('mongodb+srv://user:p%40ss@cluster0.example.mongodb.net/?retryWrites=true'),
      'mongodb+srv://user:p%40ss@cluster0.example.mongodb.net/?retryWrites=true',
    );
    assert.equal(
      normalizeMongoUri('mongodb+srv://user:p/a?s@s@cluster0.example.mongodb.net/db'),
      'mongodb+srv://user:p%2Fa%3Fs%40s@cluster0.example.mongodb.net/db',
    );
  });
});

describe('RxAssure Express API integration tests', () => {
  let app;
  let adminDoc;
  let adminToken;

  before(async () => {
    app = createApp();
    const passwordHash = await Admin.hashPassword('ChangeMe@2026!');
    adminDoc = {
      _id: new mongoose.Types.ObjectId(),
      email: 'admin@rxassure.store',
      name: 'RxAssure Superadmin',
      role: 'superadmin',
      passwordHash,
      comparePassword(plain) {
        return Admin.prototype.comparePassword.call(this, plain);
      },
    };
    adminToken = jwt.sign(
      { id: String(adminDoc._id), email: adminDoc.email, role: adminDoc.role },
      process.env.JWT_SECRET,
      { expiresIn: '1h' },
    );
  });

  after(() => {
    mock.restoreAll();
  });

  beforeEach(() => {
    mock.restoreAll();
    mock.method(Admin, 'findById', () => ({
      select: () => ({
        lean: async () => ({
          _id: adminDoc._id,
          email: adminDoc.email,
          name: adminDoc.name,
          role: adminDoc.role,
        }),
      }),
    }));
  });

  it('GET /api/health returns ok status and timestamp', async () => {
    const res = await invokeApp(app, '/api/health');
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.ok(body.db);
    assert.ok(body.timestamp);
  });

  it('CORS allows ctrl.rxassure.store and blocks unauthorized origins', async () => {
    const okRes = await invokeApp(app, '/api/health', {
      headers: { Origin: 'https://ctrl.rxassure.store' },
    });
    assert.equal(okRes.status, 200);
    assert.equal(
      okRes.headers.get('access-control-allow-origin'),
      'https://ctrl.rxassure.store',
    );

    const blockedRes = await invokeApp(app, '/api/health', {
      headers: { Origin: 'https://evil-site.example' },
    });
    assert.equal(blockedRes.status, 403);
  });

  it('POST /api/auth/login validates password and returns token + user/admin', async () => {
    mock.method(Admin, 'findOne', async ({ email }) =>
      email === adminDoc.email ? adminDoc : null,
    );

    const badRes = await invokeApp(app, '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@rxassure.store',
        password: 'wrong',
      }),
    });
    assert.equal(badRes.status, 401);

    const goodRes = await invokeApp(app, '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@rxassure.store',
        password: 'ChangeMe@2026!',
      }),
    });
    assert.equal(goodRes.status, 200);
    const data = await goodRes.json();
    assert.ok(data.token);
    assert.equal(data.admin.email, 'admin@rxassure.store');
    assert.equal(data.user.email, 'admin@rxassure.store');
  });

  it('Admin endpoints reject unauthenticated requests with 401 and GET /api/auth/me succeeds with token', async () => {
    const unauth = await invokeApp(app, '/api/admin/dashboard');
    assert.equal(unauth.status, 401);

    const meRes = await invokeApp(app, '/api/auth/me', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(meRes.status, 200);
    const me = await meRes.json();
    assert.equal(me.admin.email, 'admin@rxassure.store');
  });

  it('POST /api/admin/stores rejects Base64 URLs and duplicate slugs (409)', async () => {
    const basePayload = {
      storeType: 'retail',
      storeName: 'Sharma Medical Store',
      city: 'Agra',
      locality: 'Sanjay Place',
      storeSlug: 'sharma-medical-sanjay-place',
      address: 'Shop 12, Sanjay Place, Agra 282002',
      registeredMobile: '9876543210',
      drugLicenseNumber: 'UP-AG-20-123456 / 21-123457',
      licenseHolderName: 'Rajesh Sharma',
      licenseValidTill: '2029-12-31',
      pharmacistName: 'Amit Verma',
      pharmacistRegNumber: 'UPPC-45678',
      pharmacistPhotoUrl: 'data:image/png;base64,AAA',
    };

    const base64Res = await invokeApp(app, '/api/admin/stores', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(basePayload),
    });
    assert.equal(base64Res.status, 400);

    mock.method(Store, 'findOne', () => ({
      lean: async () => ({
        _id: new mongoose.Types.ObjectId(),
        storeSlug: 'sharma-medical-sanjay-place',
      }),
    }));

    const dupRes = await invokeApp(app, '/api/admin/stores', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        ...basePayload,
        pharmacistPhotoUrl:
          'https://res.cloudinary.com/demo/image/upload/p.jpg',
      }),
    });
    assert.equal(dupRes.status, 409);
  });

  it('POST /api/stores creates store from ctrl.rxassure payload shape and returns liveUrl', async () => {
    mock.method(Store, 'findOne', () => ({ lean: async () => null }));
    mock.method(Store, 'create', async (doc) => ({
      ...doc,
      _id: new mongoose.Types.ObjectId(),
      createdAt: new Date(),
      updatedAt: new Date(),
    }));

    const res = await invokeApp(app, '/api/stores', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        storeType: 'retail',
        storeName: 'Khandelwal Chemist',
        stateCode: 'up',
        city: 'Agra',
        locality: 'Kamla Nagar',
        storeSlug: 'khandelwal-chemist-kamla-nagar',
        address: 'B-44 Main Market Road, Kamla Nagar, Agra 282005',
        registeredMobile: '9719234509',
        drugLicenseNumber: 'UP-AG-20-441209 / 21-441210',
        licenseHolderName: 'Mukesh Khandelwal',
        licenseValidTill: '2028-11-15',
        pharmacistName: 'Rohan Dixit',
        pharmacistRegNumber: 'UPPC-53019',
        storeImageUrl:
          'https://res.cloudinary.com/demo/image/upload/store.jpg',
        ownerImageUrl:
          'https://res.cloudinary.com/demo/image/upload/owner.jpg',
        templateId: 'hindi-bilingual',
        colorTheme: 'clinical-teal',
      }),
    });

    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(
      data.liveUrl,
      'https://up.rxassure.store/agra/khandelwal-chemist-kamla-nagar',
    );
    assert.equal(
      data.store.pharmacistPhotoUrl,
      'https://res.cloudinary.com/demo/image/upload/owner.jpg',
    );
    assert.equal(data.store.city, 'agra');
  });

  it('PATCH /api/admin/stores/:id enforces slugLocked unless forceUnlockSlug is true', async () => {
    const storeId = new mongoose.Types.ObjectId();
    const doc = {
      _id: storeId,
      storeType: 'retail',
      storeName: 'Locked Store',
      stateCode: 'up',
      city: 'agra',
      locality: 'Tajganj',
      storeSlug: 'locked-store',
      slugLocked: true,
      address: 'Tajganj, Agra',
      registeredMobile: '9876543210',
      drugLicenseNumber: 'UP-AG-20-1',
      licenseHolderName: 'Owner',
      licenseValidTill: new Date('2029-12-31'),
      pharmacistName: 'Pharmacist',
      pharmacistRegNumber: 'UPPC-1',
      pharmacistPhotoUrl:
        'https://res.cloudinary.com/demo/image/upload/p.jpg',
      templateId: 'classic-medical',
      colorTheme: 'clinical-emerald',
      isActive: true,
      save: async function save() {
        return this;
      },
    };

    mock.method(Store, 'findById', async () => doc);
    mock.method(Store, 'findOne', () => ({ lean: async () => null }));

    const lockedRes = await invokeApp(app, `/api/admin/stores/${storeId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ storeSlug: 'new-slug' }),
    });
    assert.equal(lockedRes.status, 409);

    const unlockedRes = await invokeApp(app, `/api/admin/stores/${storeId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        storeSlug: 'new-slug',
        forceUnlockSlug: true,
        templateId: 'modern-trust',
      }),
    });
    assert.equal(unlockedRes.status, 200);
    const updated = await unlockedRes.json();
    assert.equal(updated.store.storeSlug, 'new-slug');
    assert.equal(updated.store.templateId, 'modern-trust');
  });

  it('GET /api/public/stores/:city/:storeSlug enforces .select("-ptr -ptc") for retail', async () => {
    const retailStore = {
      _id: new mongoose.Types.ObjectId(),
      storeType: 'retail',
      storeName: 'Retail Store',
      stateCode: 'up',
      city: 'agra',
      locality: 'Sanjay Place',
      storeSlug: 'demo-sharma-medical',
      address: 'Shop 12, Sanjay Place, Agra 282002',
      registeredMobile: '9876543210',
      drugLicenseNumber: 'UP-AG-20-123456 / 21-123457',
      licenseHolderName: 'Rajesh Sharma',
      licenseValidTill: new Date('2029-12-31'),
      pharmacistName: 'Amit Verma',
      pharmacistRegNumber: 'UPPC-45678',
      pharmacistPhotoUrl:
        'https://res.cloudinary.com/demo/image/upload/p.jpg',
      templateId: 'classic-medical',
      colorTheme: 'emerald',
      lastStockUpdatedAt: new Date(),
      isActive: true,
    };

    let selectedProjection = null;
    mock.method(Store, 'findOne', () => ({
      lean: async () => retailStore,
    }));
    mock.method(MedicineStock, 'find', () => ({
      sort: () => ({
        select(proj) {
          selectedProjection = proj;
          return this;
        },
        lean: async () => [
          {
            _id: new mongoose.Types.ObjectId(),
            brandName: 'Dolo 650',
            genericName: 'Paracetamol 650mg',
            manufacturer: 'Micro Labs',
            inStock: true,
            mrp: 33.75,
            ptr: 20,
            ptc: 33.75,
          },
        ],
      }),
    }));

    const retailRes = await invokeApp(
      app,
      '/api/public/stores/agra/demo-sharma-medical',
    );
    assert.equal(retailRes.status, 200);
    assert.equal(retailRes.headers.get('cache-control'), 'public, max-age=60');
    assert.equal(selectedProjection, '-ptr -ptc');

    const retailJson = await retailRes.json();
    assert.equal(retailJson.store.colorTheme, 'clinical-emerald');
    assert.equal(retailJson.stock.length, 1);
    assert.equal('ptr' in retailJson.stock[0], false);
    assert.equal('ptc' in retailJson.stock[0], false);
    assert.equal(retailJson.stock[0].mrp, 33.75);

    const compatRes = await invokeApp(
      app,
      '/api/stores/agra/demo-sharma-medical',
    );
    assert.equal(compatRes.status, 200);
    const compatJson = await compatRes.json();
    assert.equal(compatJson.storeName, 'Retail Store');
    assert.ok(compatJson.drugLicense.form20);
    assert.equal('ptr' in compatJson.stock[0], false);
  });

  it('GET /api/public/stores/:city/:storeSlug returns ptr & ptc for hospital and 404 for missing stores', async () => {
    const hospitalStore = {
      _id: new mongoose.Types.ObjectId(),
      storeType: 'hospital',
      storeName: 'Agra Hospital Pharmacy',
      stateCode: 'up',
      city: 'agra',
      locality: 'Delhi Gate',
      storeSlug: 'demo-agra-hospital',
      address: 'Delhi Gate, Agra 282002',
      registeredMobile: '9837011223',
      drugLicenseNumber: 'UP-AG-20F-889120 / 21F-889121',
      licenseHolderName: 'Dr. S. K. Agarwal',
      licenseValidTill: new Date('2030-03-31'),
      pharmacistName: 'Priya Kulshrestha',
      pharmacistRegNumber: 'UPPC-61204',
      pharmacistPhotoUrl:
        'https://res.cloudinary.com/demo/image/upload/p2.jpg',
      templateId: 'hospital-clinical',
      colorTheme: 'trust-navy',
      lastStockUpdatedAt: new Date(),
      isActive: true,
    };

    mock.method(Store, 'findOne', ({ storeSlug }) => ({
      lean: async () =>
        storeSlug === 'demo-agra-hospital' ? hospitalStore : null,
    }));
    mock.method(MedicineStock, 'find', () => ({
      sort: () => ({
        lean: async () => [
          {
            _id: new mongoose.Types.ObjectId(),
            brandName: 'Meronem 1g',
            genericName: 'Meropenem 1g',
            manufacturer: 'AstraZeneca',
            inStock: true,
            ptr: 1840,
            ptc: 2495,
          },
        ],
      }),
    }));

    const hospRes = await invokeApp(
      app,
      '/api/public/stores/agra/demo-agra-hospital',
    );
    assert.equal(hospRes.status, 200);
    const hospJson = await hospRes.json();
    assert.equal(hospJson.stock[0].ptr, 1840);
    assert.equal(hospJson.stock[0].ptc, 2495);
    assert.equal(hospJson.stock[0].inStock, true);

    const notFoundRes = await invokeApp(
      app,
      '/api/public/stores/agra/nonexistent-store',
    );
    assert.equal(notFoundRes.status, 404);
  });

  it('GET /api/public/stores returns active public directory stores with cache headers', async () => {
    const storeId = new mongoose.Types.ObjectId();
    mock.method(Store, 'find', () => ({
      sort() {
        return this;
      },
      limit() {
        return this;
      },
      lean: async () => [
        {
          _id: storeId,
          storeType: 'retail',
          storeName: 'Sharma Medical Store',
          stateCode: 'up',
          city: 'agra',
          locality: 'Sanjay Place',
          storeSlug: 'demo-sharma-medical',
          address: 'Sanjay Place, Agra 282002',
          registeredMobile: '9876543210',
          drugLicenseNumber: 'UP-AG-20-123456 / 21-123457',
          licenseHolderName: 'Rajesh Sharma',
          licenseValidTill: new Date('2029-12-31'),
          pharmacistName: 'Amit Verma',
          pharmacistRegNumber: 'UPPC-45678',
          pharmacistPhotoUrl:
            'https://res.cloudinary.com/demo/image/upload/p.jpg',
          templateId: 'classic-medical',
          colorTheme: 'clinical-emerald',
          lastStockUpdatedAt: new Date(),
          isActive: true,
        },
      ],
    }));

    const res = await invokeApp(app, '/api/public/stores');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'public, max-age=60');
    const data = await res.json();
    assert.equal(data.stores.length, 1);
    assert.equal(data.stores[0].citySlug, 'agra');
    assert.equal(data.stores[0].storeSlug, 'demo-sharma-medical');
  });

  it('GET /api/admin/dashboard returns KPI stats and paginated submissions', async () => {
    const storeId = new mongoose.Types.ObjectId();
    mock.method(Store, 'aggregate', async () => [
      {
        total: [{ count: 2 }],
        retail: [{ count: 1 }],
        hospital: [{ count: 1 }],
        today: [{ count: 2 }],
        week: [{ count: 2 }],
      },
    ]);
    mock.method(Store, 'countDocuments', async () => 1);
    mock.method(Store, 'find', () => ({
      sort() {
        return this;
      },
      skip() {
        return this;
      },
      limit() {
        return this;
      },
      lean: async () => [
        {
          _id: storeId,
          storeType: 'retail',
          storeName: 'Sharma Medical',
          stateCode: 'up',
          city: 'agra',
          locality: 'Sanjay Place',
          storeSlug: 'demo-sharma-medical',
          slugLocked: true,
          address: 'Sanjay Place, Agra',
          registeredMobile: '9876543210',
          drugLicenseNumber: 'UP-AG-20-123456',
          licenseHolderName: 'Rajesh Sharma',
          licenseValidTill: new Date('2029-12-31'),
          pharmacistName: 'Amit Verma',
          pharmacistRegNumber: 'UPPC-45678',
          pharmacistPhotoUrl:
            'https://res.cloudinary.com/demo/image/upload/p.jpg',
          templateId: 'classic-medical',
          colorTheme: 'clinical-emerald',
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    }));

    const res = await invokeApp(
      app,
      '/api/admin/dashboard?search=Sharma&limit=10',
      {
        headers: { Authorization: `Bearer ${adminToken}` },
      },
    );
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.deepEqual(data.stats, {
      totalSubmissions: 2,
      retailCount: 1,
      hospitalCount: 1,
      submittedToday: 2,
      submittedThisWeek: 2,
    });
    assert.equal(data.recentSubmissions.length, 1);
    assert.equal(
      data.recentSubmissions[0].liveUrl,
      'https://up.rxassure.store/agra/demo-sharma-medical',
    );
  });

  it('POST /api/admin/stores/:id/stock replaces stock and updates lastStockUpdatedAt', async () => {
    const storeId = new mongoose.Types.ObjectId();
    const originalTimestamp = new Date('2026-01-01T00:00:00Z');
    const storeDoc = {
      _id: storeId,
      storeType: 'retail',
      lastStockUpdatedAt: originalTimestamp,
      save: async function save() {
        return this;
      },
    };

    let deletedFilter = null;
    let insertedDocs = null;

    mock.method(Store, 'findById', async () => storeDoc);
    mock.method(MedicineStock, 'deleteMany', async (filter) => {
      deletedFilter = filter;
      return { deletedCount: 1 };
    });
    mock.method(MedicineStock, 'insertMany', async (docs) => {
      insertedDocs = docs;
      return docs;
    });
    mock.method(MedicineStock, 'find', () => ({
      sort: () => ({
        lean: async () =>
          (insertedDocs || []).map((doc) => ({
            ...doc,
            _id: new mongoose.Types.ObjectId(),
          })),
      }),
    }));

    const res = await invokeApp(app, `/api/admin/stores/${storeId}/stock`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        items: [
          {
            brandName: 'Dolo 650',
            genericName: 'Paracetamol 650mg',
            manufacturer: 'Micro Labs',
            inStock: true,
            mrp: 33.75,
            ptr: 999,
          },
        ],
      }),
    });

    assert.equal(res.status, 200);
    assert.deepEqual(deletedFilter, { storeId });
    assert.equal(insertedDocs.length, 1);
    assert.equal(insertedDocs[0].ptr, null);
    assert.ok(storeDoc.lastStockUpdatedAt > originalTimestamp);

    const body = await res.json();
    assert.equal(body.count, 1);
    assert.equal('ptr' in body.stock[0], false);
    assert.equal(body.stock[0].mrp, 33.75);
  });

  it('POST /api/uploads/image rejects non-image files cleanly via multer fileFilter', async () => {
    const form = new FormData();
    form.append(
      'photo',
      new Blob(['hello world'], { type: 'text/plain' }),
      'notes.txt',
    );

    const res = await invokeApp(app, '/api/uploads/image', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: form,
    });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.match(data.message, /Unsupported image type/i);
  });

  it('POST /api/public/draft-requests validates consent and saves draft request', async () => {
    const missingConsent = await invokeApp(app, '/api/public/draft-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Ramesh Agrawal',
        mobileNumber: '9837011223',
        pharmacyName: 'Agrawal Medical Store',
        city: 'Agra',
        fullAddress: '12 M.G. Road, Agra 282002',
        consentAccepted: false,
      }),
    });
    assert.equal(missingConsent.status, 400);

    let savedPayload = null;
    mock.method(DraftRequest, 'create', async (doc) => {
      savedPayload = doc;
      return {
        ...doc,
        _id: new mongoose.Types.ObjectId(),
        createdAt: new Date(),
      };
    });

    const okRes = await invokeApp(app, '/api/public/draft-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Ramesh Agrawal',
        mobileNumber: '9837011223',
        email: 'ramesh@agrawalmed.in',
        pharmacyName: 'Agrawal Medical Store',
        pharmacyType: 'retail',
        city: 'Agra',
        state: 'Uttar Pradesh',
        fullAddress: '12 M.G. Road, Agra 282002',
        deliveryChannel: 'both',
        consentAccepted: true,
      }),
    });
    assert.equal(okRes.status, 201);
    const body = await okRes.json();
    assert.match(body.draftRequest.referenceId, /^RXD-/);
    assert.equal(savedPayload.owner.fullName, 'Ramesh Agrawal');
    assert.equal(savedPayload.pharmacy.pharmacyType, 'retail');
  });

  it('POST /api/public/enquiries saves enquiry and admin routes return & update lists', async () => {
    mock.method(Enquiry, 'create', async (doc) => ({
      ...doc,
      _id: new mongoose.Types.ObjectId(),
      createdAt: new Date(),
    }));

    const enqRes = await invokeApp(app, '/api/public/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Suresh Gupta',
        contact: '9811223344',
        pharmacyOrHospitalName: 'Gupta Medicos',
        serviceRequired: 'Hospital Pharmacy Website',
        message: 'Need PTR/PTC listing setup',
        consentAccepted: true,
      }),
    });
    assert.equal(enqRes.status, 201);
    const enqJson = await enqRes.json();
    assert.match(enqJson.enquiry.referenceId, /^RXE-/);

    const unauthDrafts = await invokeApp(app, '/api/admin/draft-requests');
    assert.equal(unauthDrafts.status, 401);

    const draftId = new mongoose.Types.ObjectId();
    mock.method(DraftRequest, 'aggregate', async () => [
      { total: [{ count: 1 }], new: [{ count: 1 }], in_progress: [], draft_sent: [], converted: [] },
    ]);
    mock.method(DraftRequest, 'countDocuments', async () => 1);
    mock.method(DraftRequest, 'find', () => ({
      sort() { return this; },
      skip() { return this; },
      limit() { return this; },
      lean: async () => [
        {
          _id: draftId,
          referenceId: 'RXD-20270101-AB12',
          owner: { fullName: 'Ramesh Agrawal', mobileNumber: '9837011223' },
          pharmacy: { pharmacyName: 'Agrawal Medical Store', city: 'Agra', pharmacyType: 'retail' },
          status: 'new',
        },
      ],
    }));

    const adminDrafts = await invokeApp(app, '/api/admin/draft-requests', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminDrafts.status, 200);
    const draftsJson = await adminDrafts.json();
    assert.equal(draftsJson.draftRequests.length, 1);
    assert.equal(draftsJson.stats.newCount, 1);

    const draftDoc = {
      _id: draftId,
      status: 'new',
      adminNotes: '',
      toObject() {
        return { _id: this._id, status: this.status, adminNotes: this.adminNotes };
      },
      async save() {
        return this;
      },
    };
    mock.method(DraftRequest, 'findById', async () => draftDoc);

    const patchDraft = await invokeApp(app, `/api/admin/draft-requests/${draftId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status: 'draft_sent', adminNotes: 'Sent WhatsApp preview' }),
    });
    assert.equal(patchDraft.status, 200);
    const patchJson = await patchDraft.json();
    assert.equal(patchJson.draftRequest.status, 'draft_sent');
  });
});
