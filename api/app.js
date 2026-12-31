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
