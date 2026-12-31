"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  PIPELINE,
  ROLES,
  SEED_STAFF,
  SEED_JOBS,
  remainingSeconds,
  isValidStage,
  applyQuotaLog,
  canOperateJob,
  consistencyCompleteness,
  suggestAssignees,
  autoAssign,
} = require("../src/model");

test("pipeline có đúng 8 bước", () => {
  assert.equal(PIPELINE.length, 8);
  assert.equal(PIPELINE[6], "Leo kiểm chứng & báo ní");
});

test("seed đủ đội video và hạn mức 120–150 giây/7 ngày", () => {
  assert.deepEqual(
    SEED_STAFF.map((s) => s.name),
    ["Trợ lý 10", "Video 13", "Video 14", "Video 15"],
  );
  for (const staff of SEED_STAFF) {
    assert.ok(staff.quotaSeconds >= 120 && staff.quotaSeconds <= 150);
    assert.equal(staff.learnedStandardV1, true);
    assert.equal(staff.driveAccess, true);
  }
  assert.equal(SEED_STAFF[0].resetDate, "2027-01-06");
});

test("seed đủ 4 việc chờ ní quyết ở bước 7", () => {
  assert.equal(SEED_JOBS.length, 4);
  assert.ok(SEED_JOBS.every((job) => job.stage === 7 && isValidStage(job.stage)));
});

test("QuotaLog cập nhật giây đã dùng và còn lại", () => {
  const staff = SEED_STAFF.find((s) => s.id === "video-15");
  const updated = applyQuotaLog(staff, { staffId: "video-15", seconds: 8 });
  assert.equal(updated.usedSeconds, staff.usedSeconds + 8);
  assert.equal(remainingSeconds(updated), remainingSeconds(staff) - 8);
  assert.throws(() => applyQuotaLog(staff, { staffId: "video-13", seconds: 1 }));
});

test("phân quyền thao tác việc theo vai trò", () => {
  const job = SEED_JOBS[0];
  assert.equal(canOperateJob(ROLES.OWNER, null, job), true);
  assert.equal(canOperateJob(ROLES.DIRECTOR, null, job), true);
  assert.equal(canOperateJob(ROLES.VIDEO_HEAD, "tro-ly-10", job), true);
  assert.equal(canOperateJob(ROLES.STAFF, "video-13", job), true);
  assert.equal(canOperateJob(ROLES.STAFF, "video-14", job), false);
  assert.equal(canOperateJob(ROLES.SOFTWARE, null, job), false);
});

test("tự chọn nhân sự còn hạn mức theo năng lực và độ quen", () => {
  const job = {
    estimatedSeconds: 30,
    requiredSkills: ["podcast"],
    familiarityTags: ["podcast"],
  };
  const suggestions = suggestAssignees(SEED_STAFF, job, new Date("2026-12-31"));
  assert.equal(suggestions[0].staff.id, "video-13");
  assert.equal(autoAssign(SEED_STAFF, job, new Date("2026-12-31")).staffId, "video-13");
  assert.ok(!suggestions.some((item) => item.staff.id === "tro-ly-10"));
});

test("hết hạn mức thì không được gợi ý, chuyển sang người còn hạn mức", () => {
  const staff = SEED_STAFF.map((item) =>
    item.id === "video-13" ? { ...item, usedSeconds: item.quotaSeconds } : item,
  );
  const result = autoAssign(
    staff,
    { estimatedSeconds: 30, requiredSkills: ["podcast"], familiarityTags: ["podcast"] },
    new Date("2026-12-31"),
  );
  assert.equal(result.assigned, true);
  assert.notEqual(result.staffId, "video-13");
});

test("gói nhất quán đi theo việc được kiểm tra độ đầy đủ", () => {
  const result = consistencyCompleteness({
    consistencyPack: {
      characterReference: "drive://character",
      originalBrief: "Brief nguyên văn",
      scriptStoryboard: "Cảnh 1",
      standardPrompt: "Prompt chuẩn",
      voiceDialogue: "Giọng nữ",
      captions: "Chữ giữ nguyên",
      style: "Da thật, một nguồn sáng",
      qcNotes: "Chưa nghe kiểm chứng thoại",
    },
  });
  assert.equal(result.ratio, 1);
  assert.deepEqual(result.missing, []);
});

test("mô hình trung tâm qua Leo và hạn mức seed chưa xác minh", () => {
  const { DISPATCH_STATUSES } = require("../src/model");
  assert.equal(DISPATCH_STATUSES.awaiting_leo_dispatch, "Chờ Leo chuyển việc");
  assert.ok(SEED_STAFF.every((staff) => staff.quotaVerified === false));
});
