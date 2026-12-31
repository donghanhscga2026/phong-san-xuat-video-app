"use strict";

/** Mô hình dữ liệu lõi của ứng dụng quản lý Phòng sản xuất video v1. */

const DISPATCH_STATUSES = Object.freeze({
  awaiting_leo_dispatch: "Chờ Leo chuyển việc",
  dispatched_to_staff: "Leo đã chuyển cho nhân sự",
  claimed_by_staff: "Nhân sự đã tự nhận/khóa việc",
  staff_reported: "Nhân sự đã báo cáo cho Leo",
  returned_to_head: "Leo đã chuyển báo cáo cho Trưởng phòng",
  reported_to_owner: "Leo đã báo ní kết quả",
});

const PIPELINE = Object.freeze([
  "Nhận yêu cầu",
  "Phân công",
  "Brief sản xuất",
  "Sản xuất",
  "QC nội bộ",
  "Nộp Drive",
  "Leo kiểm chứng & báo ní",
  "Cập nhật sổ / Hoàn thành",
]);

const ROLES = Object.freeze({
  OWNER: "owner", // Ní Cương: duyệt tất cả
  DIRECTOR: "director", // Leo: quản trị/điều phối
  VIDEO_HEAD: "video_head", // Trợ lý 10: điều hành phòng
  STAFF: "staff", // Video 13/14/15: việc của mình
  SOFTWARE: "software", // CCode1: hỗ trợ kỹ thuật
});

const SEED_STAFF = Object.freeze([
  {
    id: "tro-ly-10",
    name: "Trợ lý 10",
    role: "Trưởng phòng video",
    status: "Dừng tự tạo video — chờ reset",
    quotaSeconds: 150,
    quotaVerified: false,
    usedSeconds: 150, // Số khởi tạo, cần đối chiếu sổ thật.
    resetDate: "2027-01-06",
    learnedStandardV1: true,
    driveAccess: true,
    skills: ["điều hành", "qc"],
    familiarityTags: [],
  },
  {
    id: "video-13",
    name: "Video 13",
    role: "Nhân sự sản xuất",
    status: "Đang có việc chờ ní quyết",
    quotaSeconds: 150,
    quotaVerified: false,
    usedSeconds: 60, // Số khởi tạo, cần đối chiếu sổ thật.
    resetDate: null,
    learnedStandardV1: true,
    driveAccess: true,
    skills: ["podcast", "sản phẩm"],
    familiarityTags: ["podcast", "Reliz Device Tiens"],
  },
  {
    id: "video-14",
    name: "Video 14",
    role: "Nhân sự sản xuất",
    status: "Đang có việc chờ ní quyết",
    quotaSeconds: 120,
    quotaVerified: false,
    usedSeconds: 35, // Số khởi tạo, cần đối chiếu sổ thật.
    resetDate: null,
    learnedStandardV1: true,
    driveAccess: true,
    skills: ["người thật", "sinh nhật"],
    familiarityTags: ["váy trắng", "chị Hải Bình"],
  },
  {
    id: "video-15",
    name: "Video 15",
    role: "Nhân sự sản xuất",
    status: "Đang có việc chờ ní quyết",
    quotaSeconds: 120,
    quotaVerified: false,
    usedSeconds: 12, // Số khởi tạo, cần đối chiếu sổ thật.
    resetDate: null,
    learnedStandardV1: true,
    driveAccess: true,
    skills: ["nội dung số học"],
    familiarityTags: ["biển số nhà"],
  },
]);

const SEED_JOBS = Object.freeze([
  {
    id: "job-podcast-phan-con-lai",
    title: "Podcast “MUSE AI THỰC CHIẾN” tập 1 — phần còn lại",
    staffId: "video-13",
    stage: 7,
    decision: "Chờ ní xác nhận làm tiếp phần còn lại",
  },
  {
    id: "job-vay-trang-v3",
    title: "Chuỗi 2026–2027 váy trắng v3",
    staffId: "video-14",
    stage: 7,
    decision: "Chờ ní quyết giữ / chỉnh tiếp",
  },
  {
    id: "job-sinh-nhat-hai-binh-v2",
    title: "Sinh nhật chị Hải Bình v2",
    staffId: "video-14",
    stage: 7,
    decision: "Chờ ní xem / nghe bản v2",
  },
  {
    id: "job-bien-so-nha",
    title: "“Biển số nhà – Bí mật nằm sau những con số”",
    staffId: "video-15",
    stage: 7,
    decision: "Chờ ní quyết giữ / chỉnh / hướng tiếp theo",
  },
]);

function remainingSeconds(staff) {
  return Math.max(0, staff.quotaSeconds - staff.usedSeconds);
}

function isValidStage(stage) {
  return Number.isInteger(stage) && stage >= 1 && stage <= PIPELINE.length;
}

function applyQuotaLog(staff, log) {
  if (!staff || staff.id !== log.staffId) {
    throw new Error("QuotaLog không khớp nhân sự");
  }
  if (!Number.isFinite(log.seconds) || log.seconds <= 0) {
    throw new Error("Số giây tiêu thụ phải lớn hơn 0");
  }
  return { ...staff, usedSeconds: staff.usedSeconds + log.seconds };
}

function canOperateJob(role, actorStaffId, job) {
  if ([ROLES.OWNER, ROLES.DIRECTOR, ROLES.VIDEO_HEAD].includes(role)) return true;
  if (role === ROLES.STAFF) return actorStaffId === job.staffId;
  return false; // Phòng phần mềm hỗ trợ kỹ thuật, không tự vận hành việc video.
}

/** Gói nhất quán bắt buộc đi theo việc khi chuyển người thực thi. */
const CONSISTENCY_FIELDS = Object.freeze([
  "characterReference", // Ảnh tham chiếu nhân vật
  "originalBrief", // Brief nguyên văn của ní
  "scriptStoryboard", // Kịch bản / phân cảnh
  "standardPrompt", // Prompt chuẩn
  "voiceDialogue", // Giọng / thoại
  "captions", // Chữ / phụ đề giữ nguyên
  "style", // Phong cách hình ảnh/âm thanh
  "qcNotes", // QC và điểm chưa kiểm chứng
]);

function consistencyCompleteness(job) {
  const pack = job.consistencyPack || {};
  const present = CONSISTENCY_FIELDS.filter(
    (field) => typeof pack[field] === "string" && pack[field].trim().length > 0,
  );
  return {
    present,
    missing: CONSISTENCY_FIELDS.filter((field) => !present.includes(field)),
    ratio: present.length / CONSISTENCY_FIELDS.length,
  };
}

function isStaffAvailable(staff, neededSeconds, today = new Date()) {
  if (!staff || staff.role === "Trưởng phòng video") return false;
  if (/dừng|chờ reset|tạm nghỉ/i.test(staff.status || "")) {
    // Sau ngày reset, Trưởng phòng có thể mở lại trạng thái trong app.
    if (!staff.resetDate || new Date(staff.resetDate) > today) return false;
  }
  return remainingSeconds(staff) >= Math.max(0, neededSeconds || 0);
}

/**
 * Gợi ý/tự chọn nhân sự còn hạn mức.
 * Điểm = hạn mức còn lại (chuẩn hóa) + năng lực khớp + độ quen nhân vật/chủ đề.
 * Trưởng phòng video vẫn là người xác nhận phân phối trong vận hành.
 */
function suggestAssignees(staffList, job, today = new Date()) {
  const needed = job.estimatedSeconds || 0;
  const wantedSkills = new Set(job.requiredSkills || []);
  const wantedFamiliarity = new Set(job.familiarityTags || []);
  return staffList
    .filter((staff) => isStaffAvailable(staff, needed, today))
    .map((staff) => {
      const skills = new Set(staff.skills || []);
      const familiarity = new Set(staff.familiarityTags || []);
      const skillMatches = [...wantedSkills].filter((tag) => skills.has(tag)).length;
      const familiarityMatches = [...wantedFamiliarity].filter((tag) =>
        familiarity.has(tag),
      ).length;
      const quotaScore = Math.min(remainingSeconds(staff), 150) / 150;
      const score = quotaScore + skillMatches * 2 + familiarityMatches * 3;
      return {
        staff,
        score,
        remainingSeconds: remainingSeconds(staff),
        skillMatches,
        familiarityMatches,
        reason:
          `Còn ${remainingSeconds(staff)} giây` +
          (skillMatches ? `, khớp ${skillMatches} năng lực` : "") +
          (familiarityMatches ? `, quen ${familiarityMatches} nhân vật/chủ đề` : ""),
      };
    })
    .sort((a, b) => b.score - a.score || b.remainingSeconds - a.remainingSeconds);
}

function autoAssign(staffList, job, today = new Date()) {
  const [best] = suggestAssignees(staffList, job, today);
  if (!best) return { assigned: false, staffId: null, reason: "Không còn nhân sự đủ hạn mức" };
  return { assigned: true, staffId: best.staff.id, reason: best.reason, score: best.score };
}

module.exports = {
  DISPATCH_STATUSES,
  PIPELINE,
  ROLES,
  SEED_STAFF,
  SEED_JOBS,
  remainingSeconds,
  isValidStage,
  applyQuotaLog,
  canOperateJob,
  CONSISTENCY_FIELDS,
  consistencyCompleteness,
  isStaffAvailable,
  suggestAssignees,
  autoAssign,
};
