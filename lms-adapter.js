// lms-adapter.js - Adapter Pattern & Virtual LMS Server Simulator

// 1. Base LMS Adapter Class
export class LMSAdapter {
  constructor(universityId) {
    this.universityId = universityId;
  }

  async authenticate(lmsId, lmsPassword) {
    throw new Error("authenticate() must be implemented in child class");
  }

  async fetchCourses(lmsId, lmsPassword) {
    throw new Error("fetchCourses() must be implemented in child class");
  }

  async fetchAssignments(lmsId, lmsPassword, courses) {
    throw new Error("fetchAssignments() must be implemented in child class");
  }
}

// 2. Concrete Adapter for Korea University (한국대학교)
export class KoreaUniversityLMSAdapter extends LMSAdapter {
  constructor() {
    super("univ_ku");
    this.initSimulatedLMSDatabase();
  }

  // Initialize the mock LMS database if it doesn't exist
  initSimulatedLMSDatabase() {
    if (!localStorage.getItem("ah_simulated_lms_db")) {
      const initialCourses = [
        { id: "ku_c01", name: "알고리즘 분석", professor: "김철수 교수" },
        { id: "ku_c02", name: "컴퓨터 네트워크", professor: "이영희 교수" },
        { id: "ku_c03", name: "데이터베이스 시스템", professor: "박민수 교수" },
        { id: "ku_c04", name: "운영체제", professor: "정재홍 교수" }
      ];

      // Define default assignments with varying deadlines relative to "now"
      const now = new Date();
      
      const initialAssignments = [
        {
          id: "ku_a01",
          courseId: "ku_c01",
          title: "Dynamic Programming 실습 과제",
          description: "최장 공통 부분 수열(LCS) 알고리즘을 구현하고 시간 복잡도를 리포트로 제출하세요. 소스코드는 C++ 또는 Java로 작성하고 주석을 상세히 달아주시기 바랍니다.",
          dueDate: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString(), // 3 days later
          submissionStatus: "not_submitted",
          lmsAssignmentId: "ku_la_01"
        },
        {
          id: "ku_a02",
          courseId: "ku_c01",
          title: "Divide and Conquer 중간 과제",
          description: "합병 정렬(Merge Sort)과 퀵 정렬(Quick Sort)의 최악/평균 수행 속도를 비교 분석하는 PPT 디자인 제출.",
          dueDate: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days later
          submissionStatus: "not_submitted",
          lmsAssignmentId: "ku_la_02"
        },
        {
          id: "ku_a03",
          courseId: "ku_c02",
          title: "Socket Programming 구현 과제",
          description: "TCP 기반 Multi-threaded 웹 서버를 개발하십시오. 다중 클라이언트 요청을 효율적으로 처리해야 합니다. 소스 코드 및 동작 캡처 보고서 필수 제출.",
          dueDate: new Date(now.getTime() + 10 * 60 * 60 * 1000).toISOString(), // 10 hours later
          submissionStatus: "submitted",
          lmsAssignmentId: "ku_la_03"
        },
        {
          id: "ku_a04",
          courseId: "ku_c03",
          title: "SQL DDL & DML 기초 과제",
          description: "도서 대여점 스키마 설계 및 데이터 삽입 SQL 스크립트를 작성하여 제출하세요. 외래키 및 기본키 제약조건이 올바르게 설계되어야 합니다.",
          dueDate: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString(), // 1 day ago (Overdue if not submitted)
          submissionStatus: "not_submitted",
          lmsAssignmentId: "ku_la_04"
        },
        {
          id: "ku_a05",
          courseId: "ku_c04",
          title: "Thread Synchronization 보고서",
          description: "Mutex와 Semaphore의 차이점 및 교착 상태(Deadlock)의 발생 조건과 해결 방법에 대해 조사 서술하세요.",
          dueDate: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString(), // 14 days later
          submissionStatus: "not_submitted",
          lmsAssignmentId: "ku_la_05"
        }
      ];

      localStorage.setItem("ah_simulated_lms_db", JSON.stringify({
        courses: initialCourses,
        assignments: initialAssignments,
        config: {
          simulatePasswordError: false,
          simulateNetworkError: false,
          simulateCaptchaError: false,
          syncDelayMs: 2500
        }
      }));
    }
  }

  // Get current simulator configuration
  getSimConfig() {
    const db = JSON.parse(localStorage.getItem("ah_simulated_lms_db"));
    return db ? db.config : { simulatePasswordError: false, simulateNetworkError: false, simulateCaptchaError: false, syncDelayMs: 2500 };
  }

  // Helper to sleep for simulated connection delay
  async simulateDelay() {
    const config = this.getSimConfig();
    return new Promise(resolve => setTimeout(resolve, config.syncDelayMs));
  }

  // Validate LMS Login credentials
  async authenticate(lmsId, lmsPassword) {
    await this.simulateDelay();
    const config = this.getSimConfig();

    if (config.simulatePasswordError) {
      throw new Error("LMS 비밀번호가 변경되었거나 일치하지 않습니다. 학교 포털에서 패스워드를 확인해 주십시오.");
    }
    
    if (config.simulateNetworkError) {
      throw new Error("LMS 통합 서버에 접속할 수 없습니다. 학교 네트워크 장애 또는 무선 통신 장애일 수 있습니다.");
    }

    if (config.simulateCaptchaError) {
      throw new Error("CAPTCHA: 단기간 내 잦은 로그인 시도로 봇으로 의심받아 차단되었습니다. 수동 보안 문자 입력 단계가 필요합니다.");
    }

    // Standard credential validate logic
    if (!lmsId || lmsId.trim().length < 3) {
      throw new Error("LMS 학번/ID는 최소 3글자 이상이어야 합니다.");
    }
    if (!lmsPassword || lmsPassword.trim().length < 4) {
      throw new Error("LMS 비밀번호는 최소 4글자 이상이어야 합니다.");
    }

    return true;
  }

  // Fetch course list from virtual LMS
  async fetchCourses(lmsId, lmsPassword) {
    await this.simulateDelay();
    const config = this.getSimConfig();

    if (config.simulateNetworkError) {
      throw new Error("LMS 통합 서버에서 강의 목록 정보를 읽어오는데 실패했습니다 (Network Timeout).");
    }

    const db = JSON.parse(localStorage.getItem("ah_simulated_lms_db"));
    return db.courses;
  }

  // Fetch assignment lists from virtual LMS
  async fetchAssignments(lmsId, lmsPassword, courses) {
    await this.simulateDelay();
    const config = this.getSimConfig();

    if (config.simulateNetworkError) {
      throw new Error("LMS 통합 서버에서 과제 상세 데이터를 수집하는데 실패했습니다.");
    }

    const db = JSON.parse(localStorage.getItem("ah_simulated_lms_db"));
    return db.assignments;
  }
}

// 3. Adapter Manager Factory
export class LMSAdapterFactory {
  static getAdapter(universityId) {
    if (universityId === "univ_ku") {
      return new KoreaUniversityLMSAdapter();
    }
    throw new Error(`지원하지 않는 대학교 연동 코드입니다: ${universityId}`);
  }
}
