// app.js - SPA Router and Main Application Controller

import { store } from "./store.js";
import { LMSAdapterFactory } from "./lms-adapter.js";
import { initAdminPanel } from "./admin-panel.js";

// Global Application State
let currentUser = null;
let currentLMSCredentials = null;
let cachedCourses = [];
let cachedAssignments = [];

// DOM Elements
const views = {
  login: document.getElementById("view-login"),
  register: document.getElementById("view-register"),
  selectUniv: document.getElementById("view-select-univ"),
  linkLms: document.getElementById("view-link-lms"),
  syncing: document.getElementById("view-syncing"),
  dashboard: document.getElementById("view-dashboard"),
};

// 1. SPA View Router
function showView(viewName) {
  Object.keys(views).forEach(key => {
    if (key === viewName) {
      views[key].classList.add("active");
    } else {
      views[key].classList.remove("active");
    }
  });

  // Perform view-specific setup
  if (viewName === "selectUniv") {
    renderUniversityList();
  } else if (viewName === "dashboard") {
    loadDashboardData();
  }
}

// 2. Format Dates & Relative Time Calculations
function getRelativeTimeStr(dueDateStr, isSubmitted) {
  if (isSubmitted) return { text: "제출 완료", class: "submitted-time" };

  const now = new Date();
  const dueDate = new Date(dueDateStr);
  const diffMs = dueDate.getTime() - now.getTime();
  const isOverdue = diffMs < 0;
  const absDiffMs = Math.abs(diffMs);

  const diffSecs = Math.floor(absDiffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (isOverdue) {
    if (diffDays > 0) return { text: `${diffDays}일 경과 (제출 기한 넘음)`, class: "due-danger" };
    if (diffHours > 0) return { text: `${diffHours}시간 경과 (제출 기한 넘음)`, class: "due-danger" };
    return { text: "방금 전 기한 초과됨", class: "due-danger" };
  } else {
    if (diffDays > 0) {
      return { text: `${diffDays}일 ${diffHours % 24}시간 남음`, class: diffDays <= 1 ? "due-warning" : "" };
    }
    if (diffHours > 0) {
      return { text: `${diffHours}시간 ${diffMins % 60}분 남음`, class: "due-warning" };
    }
    if (diffMins > 0) {
      return { text: `${diffMins}분 남음`, class: "due-warning" };
    }
    return { text: "마감 직전!", class: "due-warning" };
  }
}

function formatAbsoluteDate(dateStr) {
  const d = new Date(dateStr);
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  
  const week = ["일", "월", "화", "수", "목", "금", "토"];
  const dayName = week[d.getDay()];

  return `${yy}/${mm}/${dd}(${dayName}) ${hh}:${min}`;
}

// 3. Render University Selection List
function renderUniversityList() {
  const container = document.getElementById("university-list-container");
  container.innerHTML = "";
  
  const universities = store.getUniversities();
  universities.forEach(univ => {
    const item = document.createElement("div");
    item.className = "univ-item";
    
    if (univ.lms_type === "unsupported") {
      item.classList.add("disabled");
      item.innerHTML = `
        <div class="univ-item-info">
          <h4>${univ.name}</h4>
          <span>지원 대기 중 (Phase 2 예정)</span>
        </div>
        <span style="font-size: 0.85rem; color: var(--color-muted);">❌ 미지원</span>
      `;
    } else {
      item.innerHTML = `
        <div class="univ-item-info">
          <h4>${univ.name}</h4>
          <span>LMS 연동 즉시 가능 (V1 Adapter)</span>
        </div>
        <span style="font-weight: 700; color: var(--color-submitted);">선택 ➔</span>
      `;
      item.addEventListener("click", () => selectUniversity(univ.id));
    }
    container.appendChild(item);
  });
}

// Handle select university action
async function selectUniversity(univId) {
  if (!currentUser) return;
  
  // Save selected university to user object in store
  const users = JSON.parse(localStorage.getItem("ah_users") || "[]");
  const uIndex = users.findIndex(u => u.id === currentUser.id);
  if (uIndex !== -1) {
    users[uIndex].universityId = univId;
    localStorage.setItem("ah_users", JSON.stringify(users));
    currentUser = users[uIndex];
  }
  
  showToast(`${store.getUniversity(univId).name}가 선택되었습니다.`);
  showView("linkLms");
}

// 4. Sync Sequence Logic (Syncing Loader Controller)
async function startSyncProcess(lmsId, lmsPassword, navigateToDashboardOnSuccess = true) {
  showView("syncing");
  const statusMsg = document.getElementById("sync-status-msg");
  const statusDetail = document.getElementById("sync-status-detail");
  
  const updateLoader = (msg, detail) => {
    statusMsg.textContent = msg;
    statusDetail.textContent = detail;
  };

  try {
    const adapter = LMSAdapterFactory.getAdapter(currentUser.universityId);
    
    // Step 1: Authentication verification
    updateLoader("LMS 서버 인증 중...", "학교 포털 계정 정보를 검증하고 있습니다.");
    await adapter.authenticate(lmsId, lmsPassword);
    
    // Step 2: Course sync
    updateLoader("수강 강좌 목록 수집 중...", "이번 학기 등록된 강의 데이터를 조회 중입니다.");
    const courses = await adapter.fetchCourses(lmsId, lmsPassword);
    
    // Step 3: Assignment sync
    updateLoader("과제 리스트 동기화 중...", "각 강의의 기한 정보 및 제출 여부를 가져오고 있습니다.");
    const assignments = await adapter.fetchAssignments(lmsId, lmsPassword, courses);
    
    // Save to Database Cache
    store.saveCourses(currentUser.id, courses);
    store.saveAssignments(currentUser.id, assignments);
    
    const nowStr = new Date().toISOString();
    store.saveLMSCredentials(currentUser.id, lmsId, lmsPassword);
    store.updateSyncStatus(currentUser.id, "success", nowStr);
    
    showToast("모든 과제 데이터가 성공적으로 동기화되었습니다!");
    
    if (navigateToDashboardOnSuccess) {
      showView("dashboard");
    } else {
      loadDashboardData();
    }
  } catch (error) {
    console.error("Sync Error", error);
    store.updateSyncStatus(currentUser.id, "failed", new Date().toISOString());
    
    alert(`동기화 실패:\n${error.message}`);
    
    // If sync failed, return to credentials linking view
    showView("linkLms");
  }
}

// 5. Load and Render Dashboard
function loadDashboardData() {
  if (!currentUser) {
    showView("login");
    return;
  }
  
  // Set User Profile UI
  document.getElementById("sidebar-user-email").textContent = currentUser.username;
  const university = store.getUniversity(currentUser.universityId);
  const univLabel = university ? `${university.name} 연동됨` : "대학 미선택";
  document.getElementById("sidebar-user-univ").textContent = univLabel;

  // Retrieve data from DB
  cachedCourses = store.getCourses(currentUser.id);
  cachedAssignments = store.getAssignments(currentUser.id);
  
  // Check LMS Credentials state to render Settings
  renderSettingsInfo();

  // Populate Course Filter Dropdown
  const courseFilter = document.getElementById("filter-course");
  courseFilter.innerHTML = '<option value="all">전체 수강 과목</option>';
  cachedCourses.forEach(course => {
    const opt = document.createElement("option");
    opt.value = course.id;
    opt.textContent = course.name;
    courseFilter.appendChild(opt);
  });

  // Calculate Last Sync Status Text
  const creds = JSON.parse(localStorage.getItem("ah_credentials") || "{}")[currentUser.id];
  const lastSyncLabel = document.getElementById("last-sync-time");
  if (creds && creds.lastSyncAt) {
    lastSyncLabel.textContent = `마지막 동기화: ${formatAbsoluteDate(creds.lastSyncAt)}`;
  } else {
    lastSyncLabel.textContent = "마지막 동기화: 기록 없음";
  }

  // Filter, Sort and Render lists
  filterAndRenderAssignments();
}

// Filter and Render assignment list
function filterAndRenderAssignments() {
  const selectedCourseId = document.getElementById("filter-course").value;
  const selectedStatus = document.getElementById("filter-status").value;
  const selectedSort = document.getElementById("sort-order").value;

  const now = new Date();
  
  // Step 1: Filter
  let filtered = cachedAssignments.filter(assign => {
    // Course Filter
    if (selectedCourseId !== "all" && assign.courseId !== selectedCourseId) {
      return false;
    }
    
    // Status Filter
    const isSubmitted = assign.submissionStatus === "submitted";
    const isOverdue = !isSubmitted && new Date(assign.dueDate) < now;
    
    if (selectedStatus === "submitted" && !isSubmitted) return false;
    if (selectedStatus === "not_submitted" && (isSubmitted || isOverdue)) return false;
    if (selectedStatus === "overdue" && !isOverdue) return false;
    
    return true;
  });

  // Step 2: Sort
  filtered.sort((a, b) => {
    if (selectedSort === "due_asc") {
      return new Date(a.dueDate) - new Date(b.dueDate);
    } else if (selectedSort === "due_desc") {
      return new Date(b.dueDate) - new Date(a.dueDate);
    } else if (selectedSort === "course_name") {
      const courseA = cachedCourses.find(c => c.id === a.courseId)?.name || "";
      const courseB = cachedCourses.find(c => c.id === b.courseId)?.name || "";
      return courseA.localeCompare(courseB, "ko");
    }
    return 0;
  });

  // Step 3: Compute Summary Stats
  let totalOverdue = 0;
  let totalUrgent = 0;
  let totalPending = 0;
  let totalSubmitted = 0;

  cachedAssignments.forEach(assign => {
    const isSubmitted = assign.submissionStatus === "submitted";
    const isOverdue = !isSubmitted && new Date(assign.dueDate) < now;
    const isUrgent = !isSubmitted && !isOverdue && (new Date(assign.dueDate).getTime() - now.getTime()) <= 24 * 60 * 60 * 1000;

    if (isSubmitted) totalSubmitted++;
    if (isOverdue) totalOverdue++;
    if (isUrgent) totalUrgent++;
    if (!isSubmitted && !isOverdue) totalPending++;
  });

  document.getElementById("stat-overdue-count").textContent = totalOverdue;
  document.getElementById("stat-urgent-count").textContent = totalUrgent;
  document.getElementById("stat-pending-count").textContent = totalPending;
  document.getElementById("stat-submitted-count").textContent = totalSubmitted;

  // Toggle active stat card borders based on numbers
  document.getElementById("stat-overdue-card").style.borderColor = totalOverdue > 0 ? "rgba(239, 68, 68, 0.45)" : "var(--panel-border)";
  document.getElementById("stat-urgent-card").style.borderColor = totalUrgent > 0 ? "rgba(249, 115, 22, 0.45)" : "var(--panel-border)";

  // Step 4: Draw UI List
  const container = document.getElementById("assignment-list-container");
  container.innerHTML = "";

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="glass-panel empty-state">
        <h3>📂 등록된 과제가 없습니다</h3>
        <p>선택하신 조건에 해당되는 과제가 없거나, LMS 계정을 아직 연결하지 않았습니다.</p>
      </div>
    `;
    return;
  }

  filtered.forEach(assign => {
    const course = cachedCourses.find(c => c.id === assign.courseId);
    const isSubmitted = assign.submissionStatus === "submitted";
    const isOverdue = !isSubmitted && new Date(assign.dueDate) < now;
    const isUrgent = !isSubmitted && !isOverdue && (new Date(assign.dueDate).getTime() - now.getTime()) <= 24 * 60 * 60 * 1000;

    const relTime = getRelativeTimeStr(assign.dueDate, isSubmitted);
    
    // Define status label
    let statusClass = "pending";
    let statusText = "미제출";
    if (isSubmitted) {
      statusClass = "submitted";
      statusText = "제출 완료";
    } else if (isOverdue) {
      statusClass = "overdue";
      statusText = "기한 초과";
    }

    const card = document.createElement("div");
    card.className = "glass-panel assignment-card";
    card.setAttribute("data-course", assign.courseId);
    if (isUrgent) card.classList.add("urgent");
    if (isOverdue) card.classList.add("overdue");

    card.innerHTML = `
      <div class="assignment-card-header">
        <span class="course-badge">${course ? course.name : "일반 강의"}</span>
        <span class="status-badge ${statusClass}">${statusText}</span>
      </div>
      <h3 class="assignment-card-title">${assign.title}</h3>
      <div class="assignment-card-meta">
        <div class="meta-item">
          📅 기한: ${formatAbsoluteDate(assign.dueDate)}
        </div>
        <div class="meta-item ${relTime.class}">
          ⏰ 남은 시간: ${relTime.text}
        </div>
      </div>
      <div class="assignment-card-description">
        <p>${assign.description || "과제 상세 설명이 없습니다."}</p>
        <div style="font-size: 0.8rem; color: var(--color-muted); margin-top: 0.75rem; display:flex; justify-content: space-between;">
          <span>담당 교수: ${course ? course.professor : "-"}</span>
          <span>LMS 과제 식별코드: ${assign.lmsAssignmentId}</span>
        </div>
      </div>
    `;

    // Collapsible Description Expand Trigger
    card.addEventListener("click", () => {
      card.classList.toggle("expanded");
    });

    container.appendChild(card);
  });
}

// 6. Settings Sub-View Render Operations
async function renderSettingsInfo() {
  const university = store.getUniversity(currentUser.universityId);
  const creds = JSON.parse(localStorage.getItem("ah_credentials") || "{}")[currentUser.id];

  const connectedDiv = document.getElementById("lms-settings-connected");
  const disconnectedDiv = document.getElementById("lms-settings-disconnected");

  if (creds) {
    connectedDiv.style.display = "block";
    disconnectedDiv.style.display = "none";

    document.getElementById("settings-univ-name").textContent = university ? university.name : "미선택";
    document.getElementById("settings-lms-id").textContent = creds.lmsId;
    document.getElementById("settings-lms-sync-time").textContent = creds.lastSyncAt ? formatAbsoluteDate(creds.lastSyncAt) : "동기화 이력 없음";
    
    const syncStatusEl = document.getElementById("settings-lms-sync-status");
    syncStatusEl.textContent = creds.syncStatus === "success" ? "동기화 성공" : (creds.syncStatus === "never" ? "대기 중" : "동기화 실패");
    syncStatusEl.className = "status-badge " + (creds.syncStatus === "success" ? "submitted" : "overdue");
  } else {
    connectedDiv.style.display = "none";
    disconnectedDiv.style.display = "block";
  }
}

// 7. Bind SMS modal simulation events
let smsTargetPhoneNumber = "";
function startSMSVerification(phone) {
  smsTargetPhoneNumber = phone;
  const modal = document.getElementById("sms-modal");
  modal.classList.add("active");
  document.getElementById("sms-code").value = "";
  document.getElementById("sms-code").focus();
}

// Handle SMS verify confirm
function confirmSMSVerification() {
  const code = document.getElementById("sms-code").value;
  if (code === "123456") {
    // Mark verified
    document.getElementById("sms-modal").classList.remove("active");
    const statusLabel = document.getElementById("phone-verified-status");
    statusLabel.textContent = "✓ 휴대폰 본인인증 완료";
    statusLabel.style.color = "var(--color-submitted)";
    
    // Disable request, enable sign-up submit
    document.getElementById("btn-request-sms").disabled = true;
    document.getElementById("reg-phone").disabled = true;
    document.getElementById("btn-submit-register").disabled = false;
    
    showToast("본인인증이 완료되었습니다.");
  } else {
    alert("인증번호가 일치하지 않습니다. (테스트용 입력값: 123456)");
  }
}

// 8. Application Initial Setup & Event Listeners Binding
document.addEventListener("DOMContentLoaded", () => {
  store.init();
  
  // Load current session state
  currentUser = store.getCurrentUser();
  if (currentUser) {
    if (!currentUser.universityId) {
      showView("selectUniv");
    } else {
      showView("dashboard");
    }
  } else {
    showView("login");
  }

  // --- Auth View Navigation Toggles ---
  document.getElementById("go-to-register").addEventListener("click", (e) => {
    e.preventDefault();
    showView("register");
  });
  
  document.getElementById("go-to-login").addEventListener("click", (e) => {
    e.preventDefault();
    showView("login");
  });

  document.getElementById("skip-lms-link").addEventListener("click", (e) => {
    e.preventDefault();
    showView("dashboard");
  });

  // --- User Registration Handling ---
  document.getElementById("btn-request-sms").addEventListener("click", () => {
    const phone = document.getElementById("reg-phone").value;
    if (!phone || phone.trim().length < 10) {
      alert("올바른 휴대폰 번호를 입력해 주세요.");
      return;
    }
    startSMSVerification(phone);
  });

  document.getElementById("btn-verify-sms").addEventListener("click", confirmSMSVerification);
  
  document.getElementById("btn-cancel-sms").addEventListener("click", () => {
    document.getElementById("sms-modal").classList.remove("active");
  });

  document.getElementById("form-register").addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = document.getElementById("reg-username").value;
    const pass = document.getElementById("reg-password").value;
    const phone = document.getElementById("reg-phone").value;

    if (pass.length < 8) {
      alert("비밀번호는 최소 8자 이상 입력해주세요.");
      return;
    }

    const regResult = await store.registerUser(username, pass, phone, null);
    if (regResult.success) {
      currentUser = regResult.user;
      // Auto login
      sessionStorage.setItem("ah_current_user_id", currentUser.id);
      showToast("회원 가입 및 자체 로그인 성공!");
      showView("selectUniv");
    } else {
      alert(regResult.message);
    }
  });

  // --- User Login Handling ---
  document.getElementById("form-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = document.getElementById("login-username").value;
    const pass = document.getElementById("login-password").value;

    const loginResult = await store.loginUser(username, pass);
    if (loginResult.success) {
      currentUser = loginResult.user;
      showToast(`${currentUser.username}님 반갑습니다!`);
      
      if (!currentUser.universityId) {
        showView("selectUniv");
      } else {
        showView("dashboard");
      }
    } else {
      alert(loginResult.message);
    }
  });

  // --- Link LMS Handling ---
  document.getElementById("form-link-lms").addEventListener("submit", async (e) => {
    e.preventDefault();
    const lmsId = document.getElementById("lms-id").value;
    const lmsPwd = document.getElementById("lms-password").value;

    // Trigger full async sync sequence
    await startSyncProcess(lmsId, lmsPwd, true);
  });

  // --- Dashboard Settings Tabs Switching ---
  document.getElementById("nav-dashboard").addEventListener("click", () => {
    document.getElementById("nav-dashboard").classList.add("active");
    document.getElementById("nav-settings").classList.remove("active");
    document.getElementById("sub-view-dashboard-main").style.display = "block";
    document.getElementById("sub-view-settings").style.display = "none";
    filterAndRenderAssignments();
  });

  document.getElementById("nav-settings").addEventListener("click", () => {
    document.getElementById("nav-dashboard").classList.remove("active");
    document.getElementById("nav-settings").classList.add("active");
    document.getElementById("sub-view-dashboard-main").style.display = "none";
    document.getElementById("sub-view-settings").style.display = "block";
    renderSettingsInfo();
  });

  // --- Refresh / Manual Sync ---
  document.getElementById("btn-refresh").addEventListener("click", async () => {
    const credentials = await store.getLMSCredentials(currentUser.id);
    if (!credentials) {
      alert("연결된 LMS 계정이 없습니다. 계정 설정에서 먼저 연동해주세요.");
      showView("linkLms");
      return;
    }
    
    // Trigger syncing (Navigates to loader first, then updates dashboard cache)
    await startSyncProcess(credentials.lmsId, credentials.lmsPassword, true);
  });

  // --- Filter Event Listeners ---
  document.getElementById("filter-course").addEventListener("change", filterAndRenderAssignments);
  document.getElementById("filter-status").addEventListener("change", filterAndRenderAssignments);
  document.getElementById("sort-order").addEventListener("change", filterAndRenderAssignments);

  // --- Settings Tab Event Handlers ---
  document.getElementById("btn-connect-lms-now").addEventListener("click", () => {
    showView("linkLms");
  });
  
  document.getElementById("btn-relink-lms").addEventListener("click", async () => {
    const cred = await store.getLMSCredentials(currentUser.id);
    if (cred) {
      document.getElementById("lms-id").value = cred.lmsId;
      document.getElementById("lms-password").value = cred.lmsPassword;
    }
    showView("linkLms");
  });

  document.getElementById("btn-disconnect-lms").addEventListener("click", () => {
    if (confirm("LMS 연동을 해제하시겠습니까? 저장된 과제 캐시와 인증 정보가 안전하게 영구 삭제됩니다.")) {
      store.deleteLMSCredentials(currentUser.id);
      showToast("LMS 연동이 해제되었습니다.");
      renderSettingsInfo();
      filterAndRenderAssignments();
    }
  });

  document.getElementById("form-change-password").addEventListener("submit", async (e) => {
    e.preventDefault();
    const curPwd = document.getElementById("change-pwd-current").value;
    const newPwd = document.getElementById("change-pwd-new").value;

    const inputHash = await store.sha256(curPwd);
    if (currentUser.passwordHash !== inputHash) {
      alert("현재 비밀번호가 일치하지 않습니다.");
      return;
    }

    if (newPwd.length < 8) {
      alert("새 비밀번호는 최소 8자 이상이어야 합니다.");
      return;
    }

    const newHash = await store.sha256(newPwd);
    const users = JSON.parse(localStorage.getItem("ah_users") || "[]");
    const idx = users.findIndex(u => u.id === currentUser.id);
    if (idx !== -1) {
      users[idx].passwordHash = newHash;
      localStorage.setItem("ah_users", JSON.stringify(users));
      currentUser = users[idx];
      alert("비밀번호 변경이 정상 완료되었습니다!");
      document.getElementById("form-change-password").reset();
    }
  });

  // --- Logout Handling ---
  document.getElementById("btn-logout").addEventListener("click", () => {
    store.logout();
    currentUser = null;
    currentLMSCredentials = null;
    showToast("로그아웃되었습니다.");
    showView("login");
  });

  // 9. Attach the developer simulator panel
  // We feed it a callback: when simulator changes state, we refresh dashboard view.
  initAdminPanel(() => {
    if (currentUser) {
      loadDashboardData();
    }
  });
});

// Toast notification rendering inside the dashboard
function showToast(message) {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    document.body.appendChild(container);
  }

  const toast = document.createElement("div");
  toast.className = "toast-notification";
  toast.innerHTML = `
    <div class="toast-body">
      <span>✓ Success: ${message}</span>
    </div>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("fade-out");
    setTimeout(() => {
      toast.remove();
    }, 500);
  }, 3500);
}
