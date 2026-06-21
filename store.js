// store.js - Local Data Persistence & Cryptography Core

const APP_SECRET = "AssignmentHubSecretPepperKey2026";
const LMS_SALT = "LMS_SALT_PBKDF2_SECURE";

// Web Crypto API Helpers for AES-GCM (256-bit) Encryption/Decryption
async function getEncryptionKey() {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(APP_SECRET),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: enc.encode(LMS_SALT),
      iterations: 100000,
      hash: "SHA-256"
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptText(text) {
  const enc = new TextEncoder();
  const key = await getEncryptionKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv },
    key,
    enc.encode(text)
  );

  // ArrayBuffer to Hex String conversion
  const encryptedBytes = new Uint8Array(encrypted);
  let ciphertextHex = "";
  encryptedBytes.forEach(b => ciphertextHex += b.toString(16).padStart(2, "0"));

  let ivHex = "";
  iv.forEach(b => ivHex += b.toString(16).padStart(2, "0"));

  return { ciphertext: ciphertextHex, iv: ivHex };
}

export async function decryptText(ciphertextHex, ivHex) {
  const key = await getEncryptionKey();
  const iv = new Uint8Array(ciphertextHex.match(/.{1,2}/g) ? ivHex.match(/.{1,2}/g).map(b => parseInt(b, 16)) : []);
  const ciphertext = new Uint8Array(ciphertextHex.match(/.{1,2}/g) ? ciphertextHex.match(/.{1,2}/g).map(b => parseInt(b, 16)) : []);

  try {
    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv },
      key,
      ciphertext
    );
    const dec = new TextDecoder();
    return dec.decode(decrypted);
  } catch (error) {
    console.error("AES decryption failed", error);
    throw new Error("LMS 계정 암호 복호화 실패. 복호화 키 혹은 데이터 오염 의심.");
  }
}

// SHA-256 Hashing for Local Login Passwords
export async function sha256(text) {
  const enc = new TextEncoder();
  const data = enc.encode(text + "UserPasswordSaltConstant");
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

// Centralized Store Object
export const store = {
  sha256,

  // Initialize Default Database State
  init() {
    if (!localStorage.getItem("ah_users")) {
      localStorage.setItem("ah_users", JSON.stringify([]));
    }
    if (!localStorage.getItem("ah_universities")) {
      const defaultUniversities = [
        { id: "univ_ku", name: "한국대학교", lms_type: "custom_ku_v1" },
        { id: "univ_su", name: "서울대학교 (Phase 2 예정)", lms_type: "unsupported" },
        { id: "univ_yu", name: "연세대학교 (Phase 2 예정)", lms_type: "unsupported" }
      ];
      localStorage.setItem("ah_universities", JSON.stringify(defaultUniversities));
    }
    if (!localStorage.getItem("ah_credentials")) {
      localStorage.setItem("ah_credentials", JSON.stringify({}));
    }
    if (!localStorage.getItem("ah_courses")) {
      localStorage.setItem("ah_courses", JSON.stringify({}));
    }
    if (!localStorage.getItem("ah_assignments")) {
      localStorage.setItem("ah_assignments", JSON.stringify({}));
    }
  },

  // 1. User Account Operations
  async registerUser(username, password, phone, universityId) {
    const users = JSON.parse(localStorage.getItem("ah_users") || "[]");
    if (users.find(u => u.username === username)) {
      return { success: false, message: "이미 사용 중인 아이디(이메일)입니다." };
    }

    const passwordHash = await sha256(password);
    const newUser = {
      id: "user_" + Math.random().toString(36).substr(2, 9),
      username,
      passwordHash,
      phone,
      isVerified: true,
      universityId,
      createdAt: new Date().toISOString()
    };

    users.push(newUser);
    localStorage.setItem("ah_users", JSON.stringify(users));
    return { success: true, user: newUser };
  },

  async loginUser(username, password) {
    const users = JSON.parse(localStorage.getItem("ah_users") || "[]");
    const user = users.find(u => u.username === username);
    if (!user) {
      return { success: false, message: "가입되지 않은 아이디입니다." };
    }

    const inputHash = await sha256(password);
    if (user.passwordHash !== inputHash) {
      return { success: false, message: "비밀번호가 일치하지 않습니다." };
    }

    sessionStorage.setItem("ah_current_user_id", user.id);
    return { success: true, user };
  },

  getCurrentUser() {
    const userId = sessionStorage.getItem("ah_current_user_id");
    if (!userId) return null;
    const users = JSON.parse(localStorage.getItem("ah_users") || "[]");
    return users.find(u => u.id === userId) || null;
  },

  logout() {
    sessionStorage.removeItem("ah_current_user_id");
  },

  // 2. LMS Credentials Operations (Encrypted)
  async saveLMSCredentials(userId, lmsId, lmsPassword) {
    const credentials = JSON.parse(localStorage.getItem("ah_credentials") || "{}");
    const encryptedPwd = await encryptText(lmsPassword);

    credentials[userId] = {
      lmsId: lmsId,
      encryptedPassword: encryptedPwd.ciphertext,
      iv: encryptedPwd.iv,
      lastSyncAt: null,
      syncStatus: "never"
    };

    localStorage.setItem("ah_credentials", JSON.stringify(credentials));
  },

  async getLMSCredentials(userId) {
    const credentials = JSON.parse(localStorage.getItem("ah_credentials") || "{}");
    const cred = credentials[userId];
    if (!cred) return null;

    const plaintextPassword = await decryptText(cred.encryptedPassword, cred.iv);
    return {
      lmsId: cred.lmsId,
      lmsPassword: plaintextPassword,
      lastSyncAt: cred.lastSyncAt,
      syncStatus: cred.syncStatus
    };
  },

  updateSyncStatus(userId, status, timestamp) {
    const credentials = JSON.parse(localStorage.getItem("ah_credentials") || "{}");
    if (credentials[userId]) {
      credentials[userId].syncStatus = status;
      credentials[userId].lastSyncAt = timestamp;
      localStorage.setItem("ah_credentials", JSON.stringify(credentials));
    }
  },

  deleteLMSCredentials(userId) {
    const credentials = JSON.parse(localStorage.getItem("ah_credentials") || "{}");
    delete credentials[userId];
    localStorage.setItem("ah_credentials", JSON.stringify(credentials));

    // Also remove cached courses and assignments
    this.saveCourses(userId, []);
    this.saveAssignments(userId, []);
  },

  // 3. Universities Operations
  getUniversities() {
    return JSON.parse(localStorage.getItem("ah_universities") || "[]");
  },

  getUniversity(id) {
    const universities = this.getUniversities();
    return universities.find(u => u.id === id) || null;
  },

  // 4. Courses Cache
  getCourses(userId) {
    const coursesMap = JSON.parse(localStorage.getItem("ah_courses") || "{}");
    return coursesMap[userId] || [];
  },

  saveCourses(userId, courses) {
    const coursesMap = JSON.parse(localStorage.getItem("ah_courses") || "{}");
    coursesMap[userId] = courses;
    localStorage.setItem("ah_courses", JSON.stringify(coursesMap));
  },

  // 5. Assignments Cache
  getAssignments(userId) {
    const assignmentsMap = JSON.parse(localStorage.getItem("ah_assignments") || "{}");
    return assignmentsMap[userId] || [];
  },

  saveAssignments(userId, assignments) {
    const assignmentsMap = JSON.parse(localStorage.getItem("ah_assignments") || "{}");
    assignmentsMap[userId] = assignments;
    localStorage.setItem("ah_assignments", JSON.stringify(assignmentsMap));
  },

  // 6. Developer Wipe Utility
  clearAllData() {
    localStorage.removeItem("ah_users");
    localStorage.removeItem("ah_credentials");
    localStorage.removeItem("ah_courses");
    localStorage.removeItem("ah_assignments");
    sessionStorage.removeItem("ah_current_user_id");
    this.init();
  }
};
