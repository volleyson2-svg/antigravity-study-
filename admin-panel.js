// admin-panel.js - Interactive LMS Event Simulator Panel

export function initAdminPanel(onDataChangedCallback) {
  // Render the simulator HTML container
  const panelDiv = document.createElement("div");
  panelDiv.id = "dev-sim-panel";
  panelDiv.className = "dev-panel collapsed";
  
  panelDiv.innerHTML = `
    <div class="dev-panel-header">
      <h3>⚙️ LMS 상태 시뮬레이터</h3>
      <button id="dev-panel-toggle" class="dev-btn-toggle">설정 ➔</button>
    </div>
    <div class="dev-panel-body">
      <div class="sim-section">
        <h4>🚨 API 예외 상황 테스트</h4>
        <label class="switch-label">
          <input type="checkbox" id="sim-pw-err">
          <span class="slider-switch"></span>
          LMS 패스워드 변경 (인증 실패)
        </label>
        <label class="switch-label">
          <input type="checkbox" id="sim-net-err">
          <span class="slider-switch"></span>
          LMS 통신 장애 (503 / 타임아웃)
        </label>
        <label class="switch-label">
          <input type="checkbox" id="sim-captcha-err">
          <span class="slider-switch"></span>
          CAPTCHA 봇 방지 차단
        </label>
      </div>

      <div class="sim-section">
        <h4>⚡ 동기화 성능 설정</h4>
        <div class="range-container">
          <span>대기 지연: <b id="delay-val">2.5s</b></span>
          <input type="range" id="sim-delay" min="500" max="6000" step="500" value="2500">
        </div>
      </div>

      <div class="sim-section">
        <h4>📝 실시간 과제 변동</h4>
        <button id="sim-add-assign" class="sim-action-btn primary">➕ 가상 LMS 신규 과제 등록</button>
        <button id="sim-toggle-submit" class="sim-action-btn">🔄 과제 제출 상태 토글</button>
      </div>

      <div class="sim-section">
        <h4>🧹 데이터 초기화</h4>
        <button id="sim-reset-db" class="sim-action-btn danger">⚠️ 전체 데이터 리셋 (초기화)</button>
      </div>
      
      <div class="sim-footer">
        <p>시뮬레이터에서 설정을 변경한 뒤, <br/><b>대시보드의 [새로고침]</b> 버튼을 눌러 확인하세요!</p>
      </div>
    </div>
  `;

  document.body.appendChild(panelDiv);

  // Setup Interaction Listeners
  const toggleBtn = document.getElementById("dev-panel-toggle");
  toggleBtn.addEventListener("click", () => {
    panelDiv.classList.toggle("collapsed");
    toggleBtn.textContent = panelDiv.classList.contains("collapsed") ? "설정 ➔" : "접기 ✖";
  });

  // Bind values from localStorage to inputs
  const loadInputs = () => {
    const db = JSON.parse(localStorage.getItem("ah_simulated_lms_db"));
    if (!db) return;

    document.getElementById("sim-pw-err").checked = db.config.simulatePasswordError;
    document.getElementById("sim-net-err").checked = db.config.simulateNetworkError;
    document.getElementById("sim-captcha-err").checked = db.config.simulateCaptchaError;
    document.getElementById("sim-delay").value = db.config.syncDelayMs;
    document.getElementById("delay-val").textContent = (db.config.syncDelayMs / 1000).toFixed(1) + "초";
  };

  loadInputs();

  // Helper to update simulation configuration
  const updateConfig = (key, value) => {
    const db = JSON.parse(localStorage.getItem("ah_simulated_lms_db"));
    if (db) {
      db.config[key] = value;
      localStorage.setItem("ah_simulated_lms_db", JSON.stringify(db));
      showToast("LMS 시뮬레이터 설정이 반영되었습니다.");
    }
  };

  // Input event listeners
  document.getElementById("sim-pw-err").addEventListener("change", (e) => {
    updateConfig("simulatePasswordError", e.target.checked);
  });
  
  document.getElementById("sim-net-err").addEventListener("change", (e) => {
    updateConfig("simulateNetworkError", e.target.checked);
  });
  
  document.getElementById("sim-captcha-err").addEventListener("change", (e) => {
    updateConfig("simulateCaptchaError", e.target.checked);
  });

  const delayInput = document.getElementById("sim-delay");
  delayInput.addEventListener("input", (e) => {
    const ms = parseInt(e.target.value);
    document.getElementById("delay-val").textContent = (ms / 1000).toFixed(1) + "초";
  });
  
  delayInput.addEventListener("change", (e) => {
    updateConfig("syncDelayMs", parseInt(e.target.value));
  });

  // Action Button: Add Assignment
  document.getElementById("sim-add-assign").addEventListener("click", () => {
    const db = JSON.parse(localStorage.getItem("ah_simulated_lms_db"));
    if (!db) return;

    const newId = "ku_a_sim_" + Date.now();
    const now = new Date();
    // Create a new deadline 2 days from now
    const dueDate = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString();

    const newAssignment = {
      id: newId,
      courseId: "ku_c02", // 컴퓨터 네트워크
      title: "🔥 긴급: 모의 백그라운드 추가 과제",
      description: "LMS 백그라운드 데이터 갱신 시뮬레이션입니다. 대시보드의 '새로고침'을 진행하면, 암호화 통신을 통해 이 항목이 마감순에 맞게 실시간으로 수집됩니다.",
      dueDate: dueDate,
      submissionStatus: "not_submitted",
      lmsAssignmentId: "ku_la_sim_" + Math.floor(Math.random() * 1000)
    };

    db.assignments.push(newAssignment);
    localStorage.setItem("ah_simulated_lms_db", JSON.stringify(db));
    showToast("가상 LMS 서버에 새 과제가 등록되었습니다! [새로고침]을 누르세요.");
  });

  // Action Button: Toggle Submission Status
  document.getElementById("sim-toggle-submit").addEventListener("click", () => {
    const db = JSON.parse(localStorage.getItem("ah_simulated_lms_db"));
    if (!db || db.assignments.length === 0) return;

    // Toggle the first assignment's status (DP 실습 과제)
    const target = db.assignments.find(a => a.id === "ku_a01");
    if (target) {
      target.submissionStatus = target.submissionStatus === "submitted" ? "not_submitted" : "submitted";
      localStorage.setItem("ah_simulated_lms_db", JSON.stringify(db));
      showToast(`'${target.title}' 상태가 [${target.submissionStatus === "submitted" ? "제출 완료" : "미제출"}]로 변경되었습니다! [새로고침]을 누르세요.`);
    }
  });

  // Action Button: Reset DB
  document.getElementById("sim-reset-db").addEventListener("click", () => {
    if (confirm("LMS 서버와 사용자 데이터를 초기값으로 리셋하시겠습니까? 로그인 상태도 해제됩니다.")) {
      localStorage.removeItem("ah_simulated_lms_db");
      localStorage.removeItem("ah_users");
      localStorage.removeItem("ah_credentials");
      localStorage.removeItem("ah_courses");
      localStorage.removeItem("ah_assignments");
      sessionStorage.removeItem("ah_current_user_id");
      
      showToast("모든 데이터가 완벽히 포맷되었습니다. 새로고침합니다.");
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    }
  });

  // Toast message utility inside the browser UI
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
        <span>💡 Sim Info: ${message}</span>
      </div>
    `;
    
    container.appendChild(toast);
    
    // Automatically fade out and remove
    setTimeout(() => {
      toast.classList.add("fade-out");
      setTimeout(() => {
        toast.remove();
      }, 500);
    }, 3000);
  }
}
