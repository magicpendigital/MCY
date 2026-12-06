import { PROVIDER_LABEL, type AiProviderId, type ModelPair } from "./aiOwnerHelpers";
import { AI_TURN_LIMITS, TIER_LABEL, failoverTiers } from "./aiFailoverTiers";
import { InfoCard } from "./AiInfoCard";

// Board AI10b "Chính → Dự phòng 1 → Dự phòng 2 → quy tắc" (plan 2026-12-06-ai-ui-build.md, slice U1). Read-only: the order is
// changed with the provider cards below (AI2), and the three limits are fixed in code (aiFailover.ts AI_TURN_LIMITS).

type Props = {
  order: readonly AiProviderId[];
  models: readonly ModelPair[];
  ready: (provider: AiProviderId) => boolean;
  usable: (provider: AiProviderId, modelId: string) => boolean;
  dirty: boolean;
};

export function AiFailoverChain({ order, models, ready, usable, dirty }: Props) {
  const tiers = failoverTiers(order, models, ready, usable);
  return <div className="aic-chainbox">
    <div className="aic-title"><h3>Thứ tự nhà cung cấp</h3>
      <InfoCard label="Dự phòng hoạt động thế nào" title="Dự phòng hoạt động thế nào"><ul>
        <li>App thử lần lượt Chính → Dự phòng 1 → Dự phòng 2 khi lỗi tạm thời, quá tải, hết hạn mức hoặc mô hình không còn.</li>
        <li>Mỗi lượt giữ chỗ ngân sách riêng; trần ngân sách vẫn áp dụng.</li>
        <li>Hết {AI_TURN_LIMITS.maxAttempts} lượt hoặc {AI_TURN_LIMITS.turnDeadlineMs / 1000} giây: học viên giữ gợi ý theo quy tắc, không thấy câu lỗi.</li>
        <li>Giới hạn của Supabase: một yêu cầu tối đa 150 giây, nên không đặt được 3 phút.</li>
        <li>Gói miễn phí của nhà cung cấp không bao giờ dùng cho bạn đồng hành (AI14).</li>
      </ul></InfoCard>
    </div>
    <p className="aic-chain" aria-label="Thứ tự thử"><b>Chính</b><i aria-hidden="true">→</i><b>Dự phòng 1</b><i aria-hidden="true">→</i><b>Dự phòng 2</b><i aria-hidden="true">→</i><span>gợi ý theo quy tắc</span></p>
    <ol className="aic-prov">
      {TIER_LABEL.map((label, i) => {
        const pair = tiers[i];
        return <li key={label} className={pair ? "aic-pr" : "aic-pr is-off"}>
          <span className="aic-o">{label}<small>lượt {i + 1}</small></span>
          <span className="aic-sel">{pair ? <>{PROVIDER_LABEL[pair.provider]} · <code>{pair.model_id}</code></> : "Chưa đặt nhà cung cấp"}</span>
          <span className={`aic-st ${pair ? "is-ok" : "is-off"}`}>{pair ? "Sẵn sàng" : "Chưa đặt"}</span>
        </li>;
      })}
    </ol>
    {dirty && <p className="ai-small">Theo thứ tự đang sửa, chưa lưu.</p>}
    <p className="aic-label">THỜI GIAN CHỜ · Owner quyết</p>
    <div className="aic-tim">
      <div className="aic-lim"><b className="aic-n">{AI_TURN_LIMITS.maxAttempts}</b><p><b>lượt tối đa</b></p></div>
      <div className="aic-lim"><b className="aic-n">{AI_TURN_LIMITS.attemptTimeoutMs / 1000} s</b><p><b>mỗi lượt</b></p></div>
      <div className="aic-lim"><b className="aic-n">{AI_TURN_LIMITS.turnDeadlineMs / 1000} s</b><p><b>tổng cả lượt</b></p></div>
    </div>
    {tiers.length === 1 && <div className="aic-warn" role="note">Mới đặt Chính. Lỗi ở lượt 1 thì học viên giữ gợi ý theo quy tắc ngay. Đặt thêm dự phòng để ít khi phải về quy tắc.</div>}
  </div>;
}
