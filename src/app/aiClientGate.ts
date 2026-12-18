// Release switch for every AI path of the learner client (plan 2026-12-19-completion-plan-m1, N4 / step B12).
// Owner 19/12: 1.0 has no AI; flip at M3.
// While false the client makes no call to the mcy-ai-assistant Edge function (no capability check, no practice pick, no
// chut-intent interpret), and shows no AI-only surface: no "Viết cho Chút" box or its consent sheet, no free-tier invite or
// card, no "Chọn buổi hôm nay cùng AI" entry. The AI code and the server stay in place for M3. Pure module (no imports), so
// the Node gate test (tests/ai-client-gate.test.mjs) can load it directly.
export const AI_CLIENT_ENABLED: boolean = false;
