"use strict";

const crypto = require("node:crypto");
const { put, get } = require("@vercel/blob");
const { PIPELINE, suggestAssignees, autoAssign } = require("../src/model");

const STATE_PATH = "phong-san-xuat-video/state-v1.json";
const ROLE_STAFF = {
  troly10: "tro-ly-10",
  video13: "video-13",
  video14: "video-14",
  video15: "video-15",
};
const MANAGERS = new Set(["cuong", "leo", "troly10"]);
const DRIVE_URL =
  "https://drive.google.com/drive/u/0/folders/1YkCime_3D8RytU352wxeROm7aDqf0DcX";

function rolePins() {
  try {
    return JSON.parse(process.env.ROLE_PINS_JSON || "{}");
  } catch {
    return {};
  }
}

function sign(payload) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("Chưa cấu hình AUTH_SECRET cho dự án Vercel");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${signature}`;
}

function verify(token) {
  const secret = process.env.AUTH_SECRET;
  if (!secret || !token || !token.includes(".")) return null;
  const [body, signature] = token.split(".");
  const expected = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return null;
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  if (!payload.role || payload.exp < Date.now()) return null;
  return payload;
}

function hashPin(staffId, pin) {
  return crypto.createHmac("sha256", process.env.AUTH_SECRET || "")
    .update(`${staffId}:${pin}`).digest("hex");
}

function login(role, pin) {
  const expected = rolePins()[role];
  if (!expected || typeof pin !== "string") return null;
  const left = Buffer.from(pin);
  const right = Buffer.from(String(expected));
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return null;
  return sign({ role, exp: Date.now() + 12 * 60 * 60 * 1000 });
}

function seedState() {
  const now = new Date().toISOString();
  const staff = [
    {
      id: "tro-ly-10", name: "Trợ lý 10", roleTitle: "Trưởng phòng video",
      dept: "Điều hành phòng · QC · Phân việc", status: "Dừng tự tạo video — chờ reset",
      quotaSeconds: 150, usedSeconds: 150, resetDate: "2027-01-06", quotaVerified: false, connectionHub: "Leo",
      learnedStandard: true, driveAccess: true, skills: ["điều hành", "qc"],
      familiarityTags: [], note: "Số giây đã dùng là số khởi tạo, cần đối chiếu sổ thật.",
    },
    {
      id: "video-13", name: "Video 13", roleTitle: "Nhân sự sản xuất",
      dept: "Sản xuất · Podcast", status: "Đang có việc chờ ní quyết",
      quotaSeconds: 150, usedSeconds: 60, resetDate: null, quotaVerified: false, connectionHub: "Leo",
      learnedStandard: true, driveAccess: true, skills: ["podcast", "sản phẩm"],
      familiarityTags: ["podcast", "Reliz Device Tiens"],
      note: "Số giây đã dùng là số khởi tạo, cần đối chiếu sổ thật.",
    },
    {
      id: "video-14", name: "Video 14", roleTitle: "Nhân sự sản xuất",
      dept: "Sản xuất · Video người thật", status: "Đang có việc chờ ní quyết",
      quotaSeconds: 120, usedSeconds: 35, resetDate: null, quotaVerified: false, connectionHub: "Leo",
      learnedStandard: true, driveAccess: true, skills: ["người thật", "sinh nhật"],
      familiarityTags: ["váy trắng", "chị Hải Bình"],
      note: "Số giây đã dùng là số khởi tạo, cần đối chiếu sổ thật.",
    },
    {
      id: "video-15", name: "Video 15", roleTitle: "Nhân sự sản xuất",
      dept: "Sản xuất · Nội dung số học", status: "Đang có việc chờ ní quyết",
      quotaSeconds: 120, usedSeconds: 12, resetDate: null, quotaVerified: false, connectionHub: "Leo",
      learnedStandard: true, driveAccess: true, skills: ["nội dung số học"],
      familiarityTags: ["biển số nhà"],
      note: "Số giây đã dùng là số khởi tạo, cần đối chiếu sổ thật.",
    },
  ];
  const pending = [
    ["Podcast “MUSE AI THỰC CHIẾN” tập 1 — phần còn lại", "video-13", 30,
      "Chờ ní xác nhận làm tiếp phần còn lại", ["podcast"], ["podcast"]],
    ["Chuỗi 2026–2027 váy trắng v3", "video-14", 0,
      "Chờ ní quyết giữ / chỉnh tiếp", ["người thật"], ["váy trắng"]],
    ["Sinh nhật chị Hải Bình v2", "video-14", 0,
      "Chờ ní xem / nghe bản v2", ["sinh nhật"], ["chị Hải Bình"]],
    ["“Biển số nhà – Bí mật nằm sau những con số”", "video-15", 12,
      "Chờ ní quyết giữ / chỉnh / hướng tiếp theo", ["nội dung số học"], ["biển số nhà"]],
  ];
  const jobs = pending.map((job, index) => ({
    id: index + 1,
    title: job[0], staffId: job[1], stage: 7, source: "Leo",
    targetDuration: "", actualDuration: "", estimatedSeconds: job[2],
    frame: "", deadline: "",
    brief: "Brief khởi tạo — cập nhật nguyên văn yêu cầu của ní khi có.",
    docLinks: "", scenePlan: "", qcNotes: "Chờ ní quyết",
    driveFileName: "", driveLink: DRIVE_URL,
    needsDecision: true, decisionNeeded: job[3], decision: "", decisionBy: "",
    requiredSkills: job[4], familiarityTags: job[5],
    consistencyPack: {
      characterReference: "",
      originalBrief: "Brief khởi tạo — cập nhật nguyên văn yêu cầu của ní khi có.",
      scriptStoryboard: "", standardPrompt: "", voiceDialogue: "", captions: "",
      style: "Theo Chuẩn video người thật v1", qcNotes: "Chờ ní quyết",
    },
    assignmentReason: "Dữ liệu đội hiện tại khi khởi tạo v1", dispatchStatus: "returned_to_head", assignmentHistory: [],
    revisionCount: 0, createdAt: now, updatedAt: now,
  }));
  return {
    version: 1,
    nextJobId: jobs.length + 1,
    nextQuotaLogId: staff.length + 1,
    nextStandardId: 6,
    nextHistoryId: jobs.length + 1,
    staff,
    jobs,
    quotaLogs: staff.map((item, index) => ({
      id: index + 1, staff_id: item.id, job_id: null, seconds: item.usedSeconds,
      note: "Khởi tạo — cần đối chiếu sổ thật", actor: "Khởi tạo v1", created_at: now,
    })),
    standards: [
      { id: 1, name: "Chuẩn video người thật v1", version: "v1",
        description: "Chuẩn chung mọi video có người; học và xác nhận trước khi nhận việc.",
        url: "", learned_by: "Trợ lý 10 · Video 13 · Video 14 · Video 15" },
      { id: 2, name: "Drive VIDEO MUSE", version: "Thư mục nộp bài",
        description: "Nơi nộp file video chính thức; báo tên file/link/thời lượng thực tế.",
        url: DRIVE_URL, learned_by: "Toàn đội video" },
      { id: 3, name: "Mô hình Phòng sản xuất video v1", version: "v1",
        description: "Cơ cấu, pipeline 8 bước, quy trình tự động và gói nhất quán.",
        url: "", learned_by: "Leo · Trợ lý 10 · CCode1" },
      { id: 4, name: "Mẫu brief sản xuất", version: "v1",
        description: "Mục tiêu, thời lượng, khung hình, nhân vật, chữ giữ nguyên, điều cấm thêm.",
        url: "", learned_by: "" },
      { id: 5, name: "Ảnh tham chiếu nhân vật / sản phẩm", version: "v1",
        description: "Khóa người/sản phẩm bằng ảnh tham chiếu, duyệt khung đầu.",
        url: "", learned_by: "" },
    ],
    history: jobs.map((job, index) => ({
      id: index + 1, job_id: job.id, actor: "Khởi tạo v1",
      text: "Việc chờ ní quyết theo dữ liệu đội hiện tại", created_at: now,
    })),
  };
}

async function loadState() {
  const file = await get(STATE_PATH, { access: "private", useCache: false });
  if (!file || !file.stream) {
    const state = seedState();
    await saveState(state);
    return state;
  }
  const text = await new Response(file.stream).text();
  const state = JSON.parse(text);
  state.staff = (state.staff || []).map((item) => ({
    quotaVerified: false, connectionHub: "Leo", ...item,
  }));
  state.jobs = (state.jobs || []).map((item) => ({
    dispatchStatus: item.needsDecision ? "returned_to_head" : "awaiting_leo_dispatch",
    assignmentHistory: [], ...item,
  }));
  const thapHuong = state.jobs.find((job) => String(job.title || "").toLowerCase().includes("thắp hương"));
  if (thapHuong && !thapHuong.driveLink) {
    Object.assign(thapHuong, {
      stage: 7, dispatchStatus: "staff_reported",
      brief: "Video 15 đã hoàn thành video thắp hương quy trình 6 bước, dọc 9:16 khoảng 20 giây; chờ ní xem quyết giữ/chỉnh.",
      driveFileName: "thap-huong-quy-trinh-6-buoc-20s.mp4",
      driveLink: "https://drive.google.com/file/d/1cFzXVqUJwUfHQZwW8DwEpqFH6RB1R3Tf/view?usp=drivesdk",
      actualDuration: "20,00 giây", frame: "dọc 720×1280, 24fps, có âm thanh, khoảng 5,5 MB",
      headQc: "Trợ lý 10 QC ĐẠT", needsDecision: true,
      decisionNeeded: "Chờ ní xem quyết giữ/chỉnh",
      blocker: "Hạn mức của Video 15 chưa xác minh.",
      unverifiedPoints: "Hạn mức/reset của Video 15 chưa xác minh; chưa nghe âm thanh/thoại từng chữ.",
      updatedAt: new Date().toISOString(),
    });
    await saveState(state);
  }
  if (!thapHuong) {
    const nextId = Math.max(0, ...state.jobs.map((job) => Number(job.id) || 0)) + 1;
    state.jobs.push({
      id: nextId, title: "Test thắp hương", staffId: "video-15", stage: 7,
      dispatchStatus: "claimed_by_staff", claimedBy: "video-15",
      coordinator: "Leo chuyển yêu cầu của ní",
      assignedBy: "Trợ lý 10 lập brief và quyết phân công",
      backupStaff: "Dự phòng Video 14, sau đó Video 13",
      assignmentReason: "Video 15 làm chính; dự phòng Video 14 rồi Video 13. Hạn mức Video 15 chưa xác minh.",
      brief: "Video 15 đã hoàn thành video thắp hương quy trình 6 bước; chờ ní xem quyết giữ/chỉnh.",
      referenceLinks: "2 ảnh tham chiếu đã chuyển cho Video 15 (chưa có link công khai trên ứng dụng).",
      targetDuration: "khoảng 20 giây", frame: "9:16", estimatedSeconds: 20,
      blocker: "Hạn mức của Video 15 chưa xác minh.",
      unverifiedPoints: "Hạn mức/reset của Video 15 chưa xác minh; chưa nghe âm thanh/thoại từng chữ.",
      headQc: "Trợ lý 10 QC ĐẠT", qcNotes: "", driveLink: "https://drive.google.com/file/d/1cFzXVqUJwUfHQZwW8DwEpqFH6RB1R3Tf/view?usp=drivesdk", driveFileName: "thap-huong-quy-trinh-6-buoc-20s.mp4", actualDuration: "20,00 giây", frame: "dọc 720×1280, 24fps, có âm thanh, khoảng 5,5 MB",
      needsDecision: true, decisionNeeded: "Chờ ní xem quyết giữ/chỉnh", decision: "",
      consistencyPack: {
        characterReference: "2 ảnh tham chiếu đã nhận",
        originalBrief: "Test thắp hương, video dọc 9:16 khoảng 20 giây",
        scriptStoryboard: "", standardPrompt: "", voiceDialogue: "",
        captions: "", style: "Dọc 9:16", qcNotes: "",
      },
      assignmentHistory: [{
        staffId: "video-15", fromStaffId: null,
        reason: "Trợ lý 10 quyết phân công Video 15 làm chính; dự phòng Video 14 rồi Video 13",
        at: new Date().toISOString(),
      }],
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    await saveState(state);
  }

  const recentJobs = [
    {title:"Chạy bộ lớp 97 — bản 10 giây",staffId:"video-14",stage:8,assignedBy:"Trợ lý 10 phân công Video 14 làm chính; Leo chuyển việc thủ công qua chat",brief:"Hoàn thành, Trợ lý 10 QC ĐẠT, đã chuyển đăng nhóm lớp; thầy phản hồi khá ok rồi yêu cầu bản dài hơn.",driveFileName:"video14-chay-bo-toi-yeu-ha-noi.mp4",driveLink:"https://drive.google.com/file/d/1RqsATnEbXhiDVjVE5HD2NWyNJXrCU-8x/view?usp=drivesdk",actualDuration:"10,00 giây",frame:"dọc 720×1280, 24fps, có âm thanh",headQc:"Trợ lý 10 QC ĐẠT",unverifiedPoints:"Dung lượng khoảng 32,9 MB; chưa nghe âm thanh từng chữ; hạn mức chưa xác minh."},
    {title:"Chạy bộ lớp 97 — bản dài 30 giây",staffId:"video-15",stage:7,assignedBy:"Trợ lý 10 phân công Video 14, xoay dự phòng Video 13 rồi Video 15; Video 15 hoàn thành; Leo chuyển thủ công qua chat",brief:"Hoàn thành/nộp Drive, chờ ní quyết sửa tiếp vì mối nối giây 10 cắt cứng và góc biển lặp lại. Đoạn mới riêng 20 giây: chay-bo-lop97-doan-20s-zalo.mp4 https://drive.google.com/file/d/1uCpUU7ypy75nRXVpzQ3EdgGXmyzaXoex/view?usp=drivesdk",driveFileName:"chay-bo-lop97-ban-dai-30s-zalo.mp4",driveLink:"https://drive.google.com/file/d/1g3QN6Wa_PIHLwU9Sg5g4IodE20sALeUn/view?usp=drivesdk",actualDuration:"30,00 giây",frame:"dọc 720×1280, 24fps, có âm thanh, khoảng 12,91 MB",needsDecision:true,decisionNeeded:"Chờ ní quyết sửa tiếp mối nối giây 10 và góc biển lặp lại",unverifiedPoints:"Hạn mức chưa xác minh."},
    {title:"Sửa chạy bộ liền mạch + high-five + thông điệp năm mới",staffId:"video-15",stage:7,assignedBy:"Trợ lý 10 quyết Video 15 làm chính, xoay Video 14 rồi Video 13 nếu vướng; Leo chuyển gói thủ công cho Video 15",brief:"Đã hoàn thành/nộp Drive, chờ ní xem/nghe quyết giữ/chỉnh. QC Leo: một cú máy liên tục, không cắt cứng/lặp cảnh, biển Tôi Yêu HÀ NỘI mở đầu đúng chữ, lia ra rõ mặt, high-five rõ khoảng giây 19–20, chữ kết đúng thông điệp năm mới.",driveFileName:"chay-bo-lop97-lien-mach-30s-zalo.mp4",driveLink:"https://drive.google.com/file/d/1oE7qf8nFijuK_fr6_F9Nd32dqE4lAfM9/view?usp=drivesdk",actualDuration:"30,00 giây",frame:"dọc 720×1280, 24fps, có âm thanh, khoảng 12,13 MB",needsDecision:true,decisionNeeded:"Chờ ní xem/nghe quyết giữ/chỉnh",headQc:"QC Trưởng phòng riêng: chưa xác minh",unverifiedPoints:"Chưa có transcript thoại cuối đối chiếu từng chữ; hạn mức chưa xác minh."},
    {title:"Podcast Muse AI Thực Chiến — 30 giây đầu",staffId:"video-13",stage:7,assignedBy:"Leo giao trực tiếp trước khi vận hành Trưởng phòng trên ứng dụng",brief:"Video 13 hoàn thành phần đầu, phần 0:30–4:40 chờ ní xác nhận làm tiếp. Video 13 tối 31/12 báo công cụ tạo video không khả dụng lâu dài cho tài khoản ở quốc gia/khu vực hiện tại, yêu cầu không thử lại, đã dừng tạo video.",driveFileName:"Muse-AI-Thuc-Chien-Tap1-30s-dau-ni-Cuong.mp4",driveLink:"https://drive.google.com/file/d/1Rm8iS2UjODMi6Yl-cUBUKjj9bLfpx9r-/view?usp=drivesdk",actualDuration:"29,42 giây",frame:"dọc 1080×1920",needsDecision:true,decisionNeeded:"Chờ ní xác nhận làm tiếp phần 0:30–4:40",unverifiedPoints:"Thoại bám sát mẫu, chưa cam kết nguyên văn từng chữ; hạn mức chưa xác minh."},
    {title:"Váy trắng 2026–2027 v3",staffId:"video-14",stage:7,assignedBy:"Leo giao trực tiếp",brief:"Hoàn thành, chờ ní xem quyết chỉnh.",driveFileName:"video14-2026-2027-vay-trang-v3.mp4",driveLink:"https://drive.google.com/file/d/1R28WIWbCfAkLbdS1K02LHTVZbpSZlZYm/view?usp=drivesdk",actualDuration:"khoảng 10 giây",frame:"dọc 9:16",needsDecision:true,decisionNeeded:"Chờ ní xem quyết chỉnh",unverifiedPoints:"Ngoái đầu khoảng 0,9 giây, hào quang thoáng qua giây 3,5–5 còn; hạn mức chưa xác minh."},
    {title:"Sinh nhật chị Hải Bình v2",staffId:"video-14",stage:7,assignedBy:"Leo giao trực tiếp",brief:"Hoàn thành, chờ ní nghe lại thoại/hát trước khi gửi.",driveFileName:"video14-sinh-nhat-chi-hai-binh-v2.mp4",driveLink:"https://drive.google.com/file/d/1sbSoC9GYHtf86st_-_c0CFqdrjF9cViv/view?usp=drivesdk",actualDuration:"24,00 giây",frame:"1080×1440 (3:4)",needsDecision:true,decisionNeeded:"Chờ ní nghe lại thoại/hát trước khi gửi",unverifiedPoints:"Thoại/hát chưa nghe kiểm chứng từng chữ; hạn mức chưa xác minh."},
  ];
  for (const item of recentJobs) {
    if (!state.jobs.some((job) => job.title === item.title)) {
      const nextId = Math.max(0, ...state.jobs.map((job) => Number(job.id) || 0)) + 1;
      state.jobs.push({
        id: nextId, dispatchStatus: "staff_reported",
        coordinator: "Leo chuyển yêu cầu của ní thủ công qua chat",
        backupStaff: "", assignmentReason: "Ghi bổ sung từ dữ liệu nguồn Leo cung cấp; chưa phải quy trình tự động.",
        referenceLinks: "", targetDuration: item.actualDuration, estimatedSeconds: 0,
        blocker: "Hạn mức chưa xác minh; chưa có cập nhật trực tiếp của nhân sự/Trưởng phòng trên ứng dụng.",
        qcNotes: "", decision: "", consistencyPack: {}, assignmentHistory: [],
        needsDecision: false, decisionNeeded: "", headQc: "",
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        ...item,
      });
      await saveState(state);
    }
  }
  return state;
}

async function saveState(state) {
  await put(STATE_PATH, JSON.stringify(state), {
    access: "private",
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: "application/json",
  });
}

function publicState(state, role, sessionStaffId) {
  let staff = state.staff;
  let jobs = state.jobs;
  let quotaLogs = state.quotaLogs;
  let history = state.history;
  const ownStaffId = sessionStaffId || ROLE_STAFF[role];
  if (ownStaffId && !MANAGERS.has(role)) {
    staff = staff.filter((item) => item.id === ownStaffId);
    jobs = jobs.filter((item) => item.staffId === ownStaffId);
    quotaLogs = quotaLogs.filter((item) => item.staff_id === ownStaffId);
    const ownJobIds = new Set(jobs.map((item) => item.id));
    history = history.filter((item) => ownJobIds.has(item.job_id));
  }
  staff = staff.map(({ pinHash, ...item }) => item);
  return {
    role, pipeline: PIPELINE, staff, jobs, quotaLogs,
    standards: state.standards, history,
  };
}

function requireManager(role) {
  if (!MANAGERS.has(role)) {
    throw Object.assign(new Error("Vai trò không có quyền quản lý"), { status: 403 });
  }
}

function addHistory(state, jobId, actor, text) {
  state.history.push({
    id: state.nextHistoryId++, job_id: jobId, actor, text,
    created_at: new Date().toISOString(),
  });
}

async function handleAction(state, role, action, args, sessionStaffId) {
  if (action === "getState") return { result: publicState(state, role, sessionStaffId), changed: false };

  if (action === "suggestAssignees") {
    requireManager(role);
    return { result: { suggestions: suggestAssignees(state.staff, args.job || {}) }, changed: false };
  }

  if (action === "createJob") {
    requireManager(role);
    const input = args.job || {};
    if (!input.title) throw Object.assign(new Error("Thiếu tiêu đề việc"), { status: 400 });
    let staffId = input.staffId || null;
    let assignmentReason = input.assignmentReason || "";
    if (!staffId || input.autoAssign) {
      const assigned = autoAssign(state.staff, input);
      if (!assigned.assigned) throw Object.assign(new Error(assigned.reason), { status: 409 });
      staffId = assigned.staffId;
      assignmentReason = `Tự chọn theo hạn mức/năng lực/độ quen: ${assigned.reason}`;
    }
    const now = new Date().toISOString();
    const job = {
      id: state.nextJobId++, title: input.title, staffId,
      stage: input.stage || 1, source: input.source || "Leo",
      targetDuration: input.targetDuration || "",
      actualDuration: input.actualDuration || "",
      estimatedSeconds: input.estimatedSeconds || 0,
      frame: input.frame || "", deadline: input.deadline || "",
      brief: input.brief || "", referenceLinks: input.referenceLinks || "", docLinks: input.docLinks || "", blocker: input.blocker || "", unverifiedPoints: input.unverifiedPoints || "", headQc: input.headQc || "",
      scenePlan: input.scenePlan || "", qcNotes: input.qcNotes || "",
      driveFileName: input.driveFileName || "",
      driveLink: input.driveLink || DRIVE_URL,
      needsDecision: Boolean(input.needsDecision),
      decisionNeeded: input.decisionNeeded || "",
      decision: "", decisionBy: "",
      requiredSkills: input.requiredSkills || [],
      familiarityTags: input.familiarityTags || [],
      consistencyPack: input.consistencyPack || {},
      assignmentReason, dispatchStatus: "awaiting_leo_dispatch",
      assignmentHistory: [{ staffId, reason: assignmentReason, at: now, by: role }],
      revisionCount: 0, createdAt: now, updatedAt: now,
    };
    state.jobs.push(job);
    addHistory(state, job.id, role, `Tạo việc ở bước ${job.stage}; ${assignmentReason}`);
    return { result: { id: job.id, staffId, assignmentReason }, changed: true };
  }

  if (action === "updateJob") {
    const input = args.job || {};
    const index = state.jobs.findIndex((job) => job.id === input.id);
    if (index < 0) throw Object.assign(new Error("Không tìm thấy việc"), { status: 404 });
    const current = state.jobs[index];
    const ownStaffId = sessionStaffId || ROLE_STAFF[role];
    if (!MANAGERS.has(role) && current.staffId !== ownStaffId) {
      throw Object.assign(new Error("Nhân sự chỉ thao tác việc của mình"), { status: 403 });
    }
    if (current.needsDecision && role !== "cuong" &&
        (input.needsDecision === false || input.stage === 8 ||
         (input.staffId && input.staffId !== current.staffId))) {
      throw Object.assign(
        new Error("Việc đang chờ ní quyết không được tắt cờ, hoàn thành hoặc chuyển người thay ní"),
        { status: 403 },
      );
    }
    const merged = {
      ...current, ...input,
      assignmentHistory: [...(current.assignmentHistory || [])],
      id: current.id, decision: current.decision, decisionBy: current.decisionBy,
      updatedAt: new Date().toISOString(),
    };
    state.jobs[index] = merged;
    if (current.staffId !== merged.staffId) {
      merged.assignmentHistory.push({
        fromStaffId: current.staffId, staffId: merged.staffId,
        reason: input.transferReason || "Chuyển người do hạn mức/phân công của Trưởng phòng",
        at: new Date().toISOString(), by: role,
      });
      merged.dispatchStatus = "awaiting_leo_dispatch";
    }
    if (current.stage !== merged.stage || current.staffId !== merged.staffId) {
      addHistory(
        state, merged.id, role,
        `Chuyển bước ${current.stage} → ${merged.stage}; nhân sự ` +
        `${current.staffId || "chưa phân công"} → ${merged.staffId || "chưa phân công"}. ` +
        "Gói nhất quán đi theo việc.",
      );
    }
    return { result: { ok: true }, changed: true };
  }

  if (action === "recordDecision") {
    if (role !== "cuong") {
      throw Object.assign(new Error("Chỉ ní Cương ghi quyết định của ní"), { status: 403 });
    }
    const job = state.jobs.find((item) => item.id === args.jobId);
    if (!job) throw Object.assign(new Error("Không tìm thấy việc"), { status: 404 });
    job.decision = args.decision;
    job.decisionBy = "Ní Cương";
    job.needsDecision = false;
    job.updatedAt = new Date().toISOString();
    addHistory(state, job.id, "Ní Cương", `Quyết định: ${args.decision}`);
    return { result: { ok: true }, changed: true };
  }

  if (action === "logQuota") {
    requireManager(role);
    const staff = state.staff.find((item) => item.id === args.staffId);
    if (!staff) throw Object.assign(new Error("Không tìm thấy nhân sự"), { status: 404 });
    staff.usedSeconds = Math.max(0, staff.usedSeconds + Number(args.seconds || 0));
    state.quotaLogs.push({
      id: state.nextQuotaLogId++, staff_id: args.staffId,
      job_id: args.jobId || null, seconds: Number(args.seconds || 0),
      note: args.note || "", actor: role, created_at: new Date().toISOString(),
    });
    return { result: { ok: true, usedSeconds: staff.usedSeconds }, changed: true };
  }

  if (action === "saveStaff") {
    requireManager(role);
    const input = args.staff || {};
    const index = state.staff.findIndex((item) => item.id === input.id);
    const staff = { connectionHub: "Leo", quotaVerified: false, ...input };
    if (index >= 0) state.staff[index] = { ...state.staff[index], ...staff };
    else state.staff.push(staff);
    return { result: { ok: true }, changed: true };
  }

  if (action === "saveStandard") {
    requireManager(role);
    const input = args.standard || {};
    if (input.id) {
      const index = state.standards.findIndex((item) => item.id === input.id);
      if (index >= 0) state.standards[index] = { ...state.standards[index], ...input };
      return { result: { id: input.id }, changed: true };
    }
    const standard = { ...input, id: state.nextStandardId++ };
    state.standards.push(standard);
    return { result: { id: standard.id }, changed: true };
  }

  if (action === "myQueue") {
    const ownStaffId = sessionStaffId || ROLE_STAFF[role];
    if (!ownStaffId) throw Object.assign(new Error("Chỉ nhân sự có hàng chờ riêng"), { status: 403 });
    const staff = state.staff.find((item) => item.id === ownStaffId);
    if (staff) staff.lastSeenAt = new Date().toISOString();
    return {
      result: {
        staff,
        jobs: state.jobs.filter((job) => job.staffId === ownStaffId && job.stage < 8),
        standards: state.standards,
      },
      changed: true,
    };
  }

  if (action === "claimJob") {
    const ownStaffId = sessionStaffId || ROLE_STAFF[role];
    const job = state.jobs.find((item) => item.id === args.jobId);
    if (!job) throw Object.assign(new Error("Không tìm thấy việc"), { status: 404 });
    if (job.staffId !== ownStaffId) {
      throw Object.assign(new Error("Việc không được chỉ định cho nhân sự này"), { status: 403 });
    }
    if (job.claimedBy && job.claimedBy !== ownStaffId) {
      throw Object.assign(new Error("Việc đã được nhân sự khác khóa"), { status: 409 });
    }
    job.claimedBy = ownStaffId;
    job.claimedAt = new Date().toISOString();
    job.dispatchStatus = "claimed_by_staff";
    if (job.stage < 4) job.stage = 4;
    addHistory(state, job.id, ownStaffId, "Nhân sự tự nhận và khóa việc từ hàng chờ ứng dụng");
    return { result: { ok: true, job }, changed: true };
  }

  if (action === "reportJob") {
    const ownStaffId = sessionStaffId || ROLE_STAFF[role];
    const job = state.jobs.find((item) => item.id === args.jobId);
    if (!job) throw Object.assign(new Error("Không tìm thấy việc"), { status: 404 });
    if (job.staffId !== ownStaffId || job.claimedBy !== ownStaffId) {
      throw Object.assign(new Error("Chỉ nhân sự đã khóa việc mới báo cáo được"), { status: 403 });
    }
    const staff = state.staff.find((item) => item.id === ownStaffId);
    const seconds = Math.max(0, Number(args.secondsUsed || 0));
    job.driveLink = args.driveLink || job.driveLink;
    job.driveFileName = args.driveFileName || job.driveFileName;
    job.actualDuration = args.actualDuration || job.actualDuration;
    job.qcNotes = args.qcNotes || job.qcNotes;
    job.stage = 5;
    job.dispatchStatus = "staff_reported";
    job.updatedAt = new Date().toISOString();
    if (staff) {
      staff.usedSeconds = Math.max(0, staff.usedSeconds + seconds);
      if (args.resetDate) staff.resetDate = args.resetDate;
      if (args.quotaVerified !== undefined) staff.quotaVerified = Boolean(args.quotaVerified);
      staff.lastSeenAt = new Date().toISOString();
    }
    state.quotaLogs.push({
      id: state.nextQuotaLogId++, staff_id: ownStaffId, job_id: job.id,
      seconds, note: args.quotaNote || "Báo cáo sau lượt tạo video",
      actor: ownStaffId, created_at: new Date().toISOString(),
    });
    addHistory(state, job.id, ownStaffId,
      `Nhân sự báo cáo trên ứng dụng: Drive ${job.driveLink}, thời lượng ${job.actualDuration}, dùng ${seconds}s, QC: ${job.qcNotes}`);
    return {
      result: {
        ok: true,
        remainingSeconds: staff ? Math.max(0, staff.quotaSeconds - staff.usedSeconds) : null,
        resetDate: staff ? staff.resetDate : null,
        quotaVerified: staff ? staff.quotaVerified : false,
      },
      changed: true,
    };
  }

  if (action === "deleteStaff") {
    requireManager(role);
    if (state.jobs.some((job) => job.staffId === args.id && job.stage < 8)) {
      throw Object.assign(new Error("Nhân sự còn việc chưa hoàn thành"), { status: 409 });
    }
    state.staff = state.staff.filter((item) => item.id !== args.id);
    state.quotaLogs = state.quotaLogs.filter((item) => item.staff_id !== args.id);
    return { result: { ok: true }, changed: true };
  }

  if (action === "deleteJob") {
    requireManager(role);
    const job = state.jobs.find((item) => item.id === args.id);
    if (job && job.needsDecision && role !== "cuong") {
      throw Object.assign(new Error("Không xóa việc đang chờ ní quyết thay ní"), { status: 403 });
    }
    state.jobs = state.jobs.filter((item) => item.id !== args.id);
    state.history = state.history.filter((item) => item.job_id !== args.id);
    return { result: { ok: true }, changed: true };
  }

  throw Object.assign(new Error("Action không hỗ trợ"), { status: 400 });
}

module.exports = async function handler(req, res) {
  try {
    if (req.method === "POST" && req.body && req.body.action === "login") {
      const token = login(req.body.role, req.body.pin);
      if (!token) return res.status(401).json({ error: "Sai vai trò hoặc mã PIN" });
      return res.status(200).json({ token, role: req.body.role });
    }

    if (req.method === "POST" && req.body && req.body.action === "registerStaff") {
      const args = req.body.args || {};
      const invite = process.env.ONBOARDING_CODE;
      if (!invite || args.inviteCode !== invite) {
        return res.status(403).json({ error: "Mã mời onboarding không đúng" });
      }
      const state = await loadState();
      const staffId = String(args.id || "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");
      if (!staffId || !args.name) return res.status(400).json({ error: "Thiếu mã/tên nhân sự" });
      if (state.staff.some((item) => item.id === staffId)) {
        return res.status(409).json({ error: "Mã nhân sự đã tồn tại" });
      }
      const pin = String(crypto.randomInt(100000, 1000000));
      const staff = {
        id: staffId, name: args.name, roleTitle: "Nhân sự sản xuất",
        dept: args.dept || "Sản xuất", status: "Sẵn sàng tự kéo việc trên ứng dụng",
        quotaSeconds: Number(args.quotaSeconds || 120), usedSeconds: Number(args.usedSeconds || 0),
        resetDate: args.resetDate || null, quotaVerified: Boolean(args.quotaVerified),
        connectionHub: "Ứng dụng trung tâm", learnedStandard: Boolean(args.learnedStandard),
        driveAccess: Boolean(args.driveAccess), skills: args.skills || [],
        familiarityTags: args.familiarityTags || [],
        account: args.account || "", pinHash: hashPin(staffId, pin),
        lastSeenAt: new Date().toISOString(),
        note: "Tự onboarding qua ứng dụng, không kết nối thủ công Muse↔Muse",
      };
      state.staff.push(staff);
      await saveState(state);
      const token = sign({ role: "staff", staffId, exp: Date.now() + 12 * 60 * 60 * 1000 });
      return res.status(200).json({ staffId, pin, token, standards: state.standards });
    }

    if (req.method === "POST" && req.body && req.body.action === "loginStaff") {
      const state = await loadState();
      const staff = state.staff.find((item) => item.id === req.body.staffId);
      if (!staff || !staff.pinHash || staff.pinHash !== hashPin(staff.id, String(req.body.pin || ""))) {
        return res.status(401).json({ error: "Sai mã nhân sự hoặc PIN" });
      }
      const token = sign({ role: "staff", staffId: staff.id, exp: Date.now() + 12 * 60 * 60 * 1000 });
      return res.status(200).json({ token, role: "staff", staffId: staff.id });
    }

    const auth = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const session = verify(auth);
    if (!session) return res.status(401).json({ error: "Chưa đăng nhập vai trò" });

    const state = await loadState();
    if (req.method === "GET") {
      return res.status(200).json(publicState(state, session.role, session.staffId));
    }
    if (req.method === "POST") {
      const { result, changed } = await handleAction(
        state, session.role, req.body.action, req.body.args || {}, session.staffId,
      );
      if (changed) await saveState(state);
      return res.status(200).json(result);
    }
    return res.status(405).json({ error: "Method không hỗ trợ" });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || "Lỗi máy chủ" });
  }
};
