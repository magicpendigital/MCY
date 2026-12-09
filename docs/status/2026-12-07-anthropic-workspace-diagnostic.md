# Anthropic: tự kiểm vì sao danh sách model báo `request_rejected` (7/12)

Kế hoạch: [plans/active/2026-12-07-ai-anthropic-workspace.md](../../plans/active/2026-12-07-ai-anthropic-workspace.md). Đây là công thức để Owner **tự chạy trong terminal PowerShell của chính mình**; agent không chạy nó và không bao giờ thấy khóa. Theo tài liệu Anthropic (trang API keys, mục "Select a workspace"), khóa được tạo cho **cả tổ chức** phải gửi header `anthropic-workspace-id: wrkspc_...` ở mọi yêu cầu, thiếu thì API trả HTTP 400 `invalid_request_error` với câu "This API key is not scoped to a workspace..."; khóa thuộc một workspace thì không cần header này (nếu gửi phải đúng workspace của khóa). Chạy biến thể 1 trước: nếu ra 400 với câu trên thì khóa thuộc cả tổ chức; chạy biến thể 2 với ID workspace (cột ID ở Console → Settings > Workspaces, bắt đầu bằng `wrkspc_`): nếu ra `HTTP 200` thì đặt đúng giá trị đó vào secret `ANTHROPIC_WORKSPACE_ID` ở Supabase → Edge Functions → Secrets (hoặc tạo khóa mới thuộc workspace đó và thay `ANTHROPIC_API_KEY`). Lệnh chỉ in mã HTTP và loại/nội dung lỗi, không in khóa; khóa nhập ẩn và bị xóa khỏi phiên ở cuối. Lệnh gọi `GET /v1/models` (chỉ đọc danh sách, không tốn tiền) với đúng phiên bản API mà máy chủ MCY dùng (`2026-10-21`).

```powershell
# Nhập khóa ẩn (không hiện trên màn hình, không vào lịch sử lệnh).
$s = Read-Host -AsSecureString 'Khoa Anthropic'
$env:ANTHROPIC_API_KEY = [System.Net.NetworkCredential]::new('', $s).Password

function Test-AnthropicModels([string]$WorkspaceId) {
  if (-not $env:ANTHROPIC_API_KEY) { 'Chua co $env:ANTHROPIC_API_KEY'; return }
  $h = @{ 'x-api-key' = $env:ANTHROPIC_API_KEY; 'anthropic-version' = '2026-10-21' }
  if ($WorkspaceId) { $h['anthropic-workspace-id'] = $WorkspaceId }
  try {
    $r = Invoke-WebRequest -Uri 'https://api.anthropic.com/v1/models?limit=5' -Headers $h -Method Get -UseBasicParsing
    "HTTP $([int]$r.StatusCode)"
  } catch {
    $resp = $_.Exception.Response
    if ($null -eq $resp) { "Khong co tra loi HTTP: $($_.Exception.GetType().Name)"; return }
    $body = $_.ErrorDetails.Message
    try { $e = ($body | ConvertFrom-Json).error; "HTTP $([int]$resp.StatusCode) $($e.type): $($e.message)" }
    catch { "HTTP $([int]$resp.StatusCode) (than tra loi khong phai JSON)" }
  }
}

try {
  # Bien the 1: khong co header workspace (dung nhu may chu MCY hien nay).
  Test-AnthropicModels

  # Bien the 2: them header workspace (thay bang ID that, bat dau bang wrkspc_).
  $ws = 'wrkspc_DAN_ID_O_DAY'
  if ($ws -like '*DAN_ID*') { 'Chua thay ID workspace that: bo qua bien the 2' } else { Test-AnthropicModels $ws }
} finally {
  # Luon xoa khoa khoi phien, ke ca khi bam Ctrl+C.
  Remove-Item Env:ANTHROPIC_API_KEY -ErrorAction SilentlyContinue
  Remove-Variable s -ErrorAction SilentlyContinue
}
```

Đọc kết quả: `HTTP 200` = khóa và (nếu có) workspace đúng; `HTTP 400 invalid_request_error: This API key is not scoped to a workspace...` = khóa thuộc cả tổ chức, cần biến thể 2; `HTTP 400`/`403`/`404` khi đã có header = ID không phải workspace của khóa hoặc khóa không có quyền ở đó; `HTTP 401 authentication_error` = khóa sai hoặc đã thu hồi. Nếu biến thể 1 ra 400 với một câu **khác**, ghi lại đúng loại lỗi (không ghi khóa) và báo kỹ thuật. Máy chủ MCY chỉ gửi header khi secret có dạng `wrkspc_` + 10 đến 64 chữ/số; màn Cấu hình AI chỉ biết "đã đặt / chưa đặt", không bao giờ thấy giá trị. Bản Edge có header này **chưa deploy** lên staging (cần Owner yêu cầu riêng).

**Bổ sung 9/12 (chưa deploy):** màn Cấu hình AI tự nêu đúng nguyên nhân, không cần chạy công thức trên nữa. Khi Anthropic từ chối đọc danh sách model, máy chủ đọc thân lỗi (giới hạn cỡ và thời gian), so với loại lỗi và câu mở đầu đã ghi trong tài liệu, rồi chỉ trả một lý do đóng: `workspace_required` (khóa thuộc cả tổ chức, chưa nêu workspace), `workspace_header_invalid` (giá trị `ANTHROPIC_WORKSPACE_ID` không phải ID hợp lệ), `workspace_not_found` (khóa này không thấy workspace đó), `permission_denied` (403 `permission_error`). Trường hợp khác màn hiện "Anthropic trả HTTP {mã} ({loại lỗi})" với loại lỗi lấy từ danh sách đã biết (khác thì `other`); Owner ghi lại mã đó và báo kỹ thuật. Chữ của Anthropic không bao giờ được trả về, ghi log hay lưu. Cho tới khi bản này được deploy, màn vẫn báo `request_rejected` như cũ, và công thức trên vẫn dùng được.
