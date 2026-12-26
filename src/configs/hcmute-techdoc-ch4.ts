import { TechDocChapter, TechDocFlowNode } from './hcmute-techdoc-types';

const FLOW_ADMIN: TechDocFlowNode[] = [
  { id: 'c4-1', label: '1. Tổng quan & theo dõi', sublabel: '38 đơn vị · Thao tác 1-click', tone: 'main', targetDocId: '4.1', systemHref: '/' },
  { id: 'c4-2', label: '2. Thẩm định cấp trường', sublabel: 'Kiểm tra A1–D2 & xuất HD07', tone: 'decision', targetDocId: '4.1', systemHref: '/admin/tham-dinh' },
  { id: 'c4-3', label: '3. Quản trị hệ thống', sublabel: '8 tab quản trị & đối soát A2/B1', tone: 'main', targetDocId: '4.2', systemHref: '/admin' },
  { id: 'c4-4', label: '4. Điều hành Ban Giám hiệu', sublabel: 'Thống kê & lộ trình 2026–2031', tone: 'done', targetDocId: '4.4', systemHref: '/thong-ke-dieu-hanh' }
];

const MERMAID_ADMIN = `flowchart TD
  A["1. Tổng quan toàn trường & Theo dõi 38 đơn vị"] --> B["2. Thẩm định hồ sơ A1–D2 (/admin/tham-dinh)"]
  B --> C{"3. Đạt chuẩn cấp trường?"}
  C -- "Chưa đạt" --> D["Yêu cầu bổ sung & xuất công văn phản hồi"]
  C -- "Đạt & khóa" --> E["4. Thống kê điều hành Ban Giám hiệu (2026–2031)"]`;

export const TECHDOC_CH4: TechDocChapter = {
  id: 'ch-4',
  order: 4,
  title: '4. Phòng Tổ chức - Nhân sự và Ban Giám hiệu',
  articles: [
    {
      id: '4.1',
      chapterId: 'ch-4',
      chapterLabel: '4. Phòng Tổ chức - Nhân sự và Ban Giám hiệu',
      title: '4.1 Tổng quan toàn trường và thẩm định 38 đơn vị',
      description: 'Giám sát tiến độ 38 đơn vị hoạt động (6 khối đơn vị), lọc 1-click theo bước thẩm định và xử lý hồ sơ trên bảng cố định toàn màn hình.',
      intro: 'Phòng Tổ chức - Nhân sự sở hữu giao diện điều hành tối giản 8 mục menu, kết hợp trang chủ Tổng quan toàn trường (có cột Thao tác nhanh từng đơn vị) và phân hệ Thẩm định cấp trường toàn màn hình.',
      quickAction: {
        entryPath: '/ → /admin/tham-dinh',
        prerequisite: 'Đăng nhập tài khoản quản trị thuộc Phòng Tổ chức - Nhân sự (admin).',
        coreSteps: [
          'Tại Tổng quan toàn trường (/), bấm trực tiếp vào từng ô bước thẩm định để lọc bảng 38 đơn vị hoặc bấm nhanh Thẩm định / 10 biểu / Phiếu trên từng dòng.',
          'Chuyển sang tab Theo dõi đơn vị (/?tab=unit-monitor) khi cần tra cứu sâu tiến độ phiếu và nhật ký hoạt động.',
          'Mở Thẩm định cấp trường (/admin/tham-dinh), rà soát đủ 5 thẻ thẩm định rồi chọn Yêu cầu bổ sung hoặc Xác nhận đạt & khóa.'
        ],
        primaryHref: '/admin/tham-dinh',
        primaryLabel: 'Mở thẩm định cấp trường',
        secondaryHref: '/',
        secondaryLabel: 'Tổng quan toàn trường'
      },
      tasks: [
        {
          number: 1,
          title: 'Tác vụ 1: Điều hành nhanh từ bảng Tổng quan toàn trường',
          purpose: 'Đối chiếu nhiệm vụ (A1), công việc (A2), VTVL (C1), người quy đổi PP2, nhân sự hiện có (D1) và nhu cầu 2026 (C3) của 38 đơn vị trên một bảng duy nhất.',
          steps: [
            'Bấm vào một trong 5 bước trên thanh Tiến độ thẩm định hồ sơ toàn trường để lọc tức thì danh sách đơn vị tương ứng.',
            'Lọc theo 6 khối đơn vị (Khoa/Viện đào tạo, Đào tạo đặc thù, Trung tâm đào tạo, Đơn vị chức năng, Trung tâm chức năng, Khối khác) và xuất Excel theo đúng phạm vi đang lọc.',
            'Dùng 3 nút Thao tác nhanh (Thẩm định, 10 biểu, Phiếu) bên phải mỗi dòng để mở thẳng không gian làm việc của đơn vị đó.'
          ],
          result: 'Phòng Tổ chức - Nhân sự kiểm soát tiến độ toàn Trường và mở đúng hồ sơ đơn vị chỉ với 1 lần nhấp.',
          actionHref: '/',
          actionLabel: 'Mở tổng quan toàn trường'
        },
        {
          number: 2,
          title: 'Tác vụ 2: Thẩm định hồ sơ và xuất bộ biểu tổng hợp toàn Trường',
          purpose: 'Rà soát chéo 10 biểu, phản hồi trực tuyến và xuất tệp tổng hợp chuẩn Hướng dẫn số 07-HD/BTCTW.',
          steps: [
            'Tại /admin/tham-dinh (thanh bộ lọc và tiêu đề bảng 6 cột ghim cố định khi cuộn), bấm Thẩm định trên dòng đơn vị cần kiểm tra.',
            'Kiểm tra đủ 5 thẻ chi tiết, nhập nhận xét thẩm định rồi bấm Yêu cầu bổ sung hoặc Xác nhận đạt.',
            'Sử dụng thanh Công cụ dữ liệu & Xuất tổng hợp toàn Trường để tải Xuất Excel tổng hợp (gọn) hoặc Xuất tổng hợp HD07 (30 sheet).'
          ],
          result: 'Kết quả thẩm định và khóa hồ sơ đồng bộ tức thì trên PostgreSQL kèm vết lịch sử đầy đủ.',
          actionHref: '/admin/tham-dinh',
          actionLabel: 'Thực hiện thẩm định'
        }
      ],
      diagramCaption: 'Luồng tổng quan, thẩm định 38 đơn vị và thống kê Ban Giám hiệu',
      mermaidCode: MERMAID_ADMIN,
      flowNodes: FLOW_ADMIN,
      troubleshooting: [
        { situation: 'Tình huống 1: Đơn vị báo đã hoàn tất nhưng vẫn ở Bước 1 · Chưa gửi', cause: 'Lãnh đạo đơn vị mới chạy kiểm tra K_KiemTra nhưng chưa bấm nút Gửi hồ sơ lên Phòng TCNS.', solution: 'Hướng dẫn đơn vị mở Hồ sơ & bảng tính 10 biểu → kiểm tra đạt 0 lỗi Phải sửa và bấm Gửi hồ sơ.' },
        { situation: 'Tình huống 2: Cần mở khóa cho đơn vị điều chỉnh sau khi đã đạt', cause: 'Phát sinh cập nhật nhân sự hoặc cơ cấu mới.', solution: 'Mở chi tiết đơn vị tại /admin/tham-dinh và chọn Mở lại hồ sơ kèm ghi chú lý do.' }
      ]
    },
    {
      id: '4.2',
      chapterId: 'ch-4',
      chapterLabel: '4. Phòng Tổ chức - Nhân sự và Ban Giám hiệu',
      title: '4.2 Quản trị hệ thống 8 phân hệ và đối soát dữ liệu',
      description: 'Điều hành thanh công cụ Header hợp nhất (Quyền ghi, Sơ đồ VTVL, Đồng bộ CSDL) và 8 tab quản trị dính trên /admin.',
      intro: 'Trang Quản trị hệ thống (/admin) được tinh gọn toàn màn hình: đưa công tắc Quyền ghi hệ thống, huy hiệu Đã đồng bộ CSDL, Sơ đồ VTVL và Bảng tính 10 biểu lên thẳng thanh Header trên cùng, bên dưới là thanh 8 tab quản trị ghim cố định khi cuộn.',
      quickAction: {
        entryPath: '/admin',
        prerequisite: 'Tài khoản có quyền Quản trị viên hệ thống (admin).',
        coreSteps: [
          'Kiểm tra trạng thái Đã đồng bộ CSDL và công tắc Quyền ghi hệ thống ngay góc phải thanh Header.',
          'Chuyển nhanh giữa 8 tab: Theo dõi đơn vị, Phiên & bảng biểu, Tài khoản & phân quyền, Đơn vị, Khóa & phân quyền phiên, Danh mục sản phẩm, Đối soát A2/B1 và Nhật ký hệ thống.',
          'Dùng tab Đối soát A2/B1 khi cần kiểm tra và đồng bộ tức thì giữa phiếu đã duyệt với bảng tính đơn vị.'
        ],
        primaryHref: '/admin',
        primaryLabel: 'Mở quản trị hệ thống',
        secondaryHref: '/admin?tab=sync-drift',
        secondaryLabel: 'Mở đối soát A2/B1'
      },
      tasks: [
        {
          number: 1,
          title: 'Tác vụ 1: Quản trị tài khoản 4 vai trò, danh mục 38 đơn vị và khóa phiên',
          purpose: 'Phân quyền chính xác (staff, unit_leader, admin, bgh), chuẩn hóa 6 khối đơn vị và kiểm soát quyền ghi theo từng giai đoạn.',
          steps: [
            'Mở tab Tài khoản & phân quyền để lọc nhanh theo nhóm vai trò (bao gồm nhóm Ban Giám hiệu) và cập nhật đơn vị công tác.',
            'Mở tab Đơn vị để quản lý 38 đơn vị hoạt động thuộc 6 khối; mọi thao tác cập nhật mã/khối đều đồng bộ an toàn trên PostgreSQL.',
            'Mở tab Khóa & phân quyền phiên (hoặc công tắc Quyền ghi trên Header) để tạm khóa nộp phiếu/chỉnh sửa biểu khi chốt đợt thẩm định.'
          ],
          result: 'Toàn bộ 910+ tài khoản và 38 đơn vị vận hành nhất quán, đúng phân quyền RBAC.',
          actionHref: '/admin?tab=accounts',
          actionLabel: 'Quản trị tài khoản'
        },
        {
          number: 2,
          title: 'Tác vụ 2: Quản lý Danh mục sản phẩm chuẩn, Đối soát A2/B1 và Nhật ký',
          purpose: 'Chuẩn hóa đầu ra toàn Trường và bảo đảm không có độ lệch giữa phiếu khảo sát và bảng tính 10 biểu.',
          steps: [
            'Cập nhật sản phẩm đầu ra dùng chung tại tab Danh mục sản phẩm để giảng viên, chuyên viên chọn nhanh khi kê khai.',
            'Mở tab Đối soát A2/B1 để rà soát và đồng bộ tự động nếu phát hiện đơn vị có phiếu đã duyệt chưa khớp dòng A2/B1.',
            'Tra cứu tab Nhật ký hệ thống theo 4 nhóm sự kiện (Đăng nhập, Phiếu & bảng biểu, Quản trị & thẩm định).'
          ],
          result: 'Dữ liệu liên tầng Phiếu ↔ Bảng tính ↔ PostgreSQL luôn khớp tuyệt đối 100%.',
          actionHref: '/admin?tab=system-logs',
          actionLabel: 'Xem nhật ký hệ thống'
        }
      ],
      diagramCaption: 'Kiến trúc 8 phân hệ quản trị hệ thống và đối soát dữ liệu',
      mermaidCode: MERMAID_ADMIN,
      flowNodes: FLOW_ADMIN,
      troubleshooting: [
        { situation: 'Tình huống 1: Cần xem thử giao diện của Lãnh đạo đơn vị hoặc Cán bộ', cause: 'Quản trị viên muốn kiểm tra trải nghiệm thực tế của đơn vị.', solution: 'Mở menu tài khoản ở góc dưới trái Sidebar và chọn chế độ xem vai trò tương ứng.' },
        { situation: 'Tình huống 2: Nhân sự mới chưa đăng nhập được bằng email @hcmute.edu.vn', cause: 'Email chưa được khai báo trong bảng user_accounts.', solution: 'Thêm mới tài khoản với đúng mã đơn vị và vai trò tại tab Tài khoản & phân quyền.' }
      ]
    },
    {
      id: '4.3',
      chapterId: 'ch-4',
      chapterLabel: '4. Phòng Tổ chức - Nhân sự và Ban Giám hiệu',
      title: '4.3 Tổng hợp báo cáo Đề án toàn Trường trình Hiệu trưởng',
      description: 'Đối soát chỉ tiêu toàn Trường, xuất báo cáo Excel theo từng chuyên đề và hoàn thiện hồ sơ trình Hiệu trưởng (President) phê duyệt.',
      intro: 'Khi các đơn vị hoàn tất thẩm định, Phòng Tổ chức - Nhân sự tổng hợp bộ số liệu chính thức toàn Trường phục vụ Hội đồng thẩm định và trình Hiệu trưởng (President) phê duyệt Đề án Vị trí việc làm.',
      quickAction: {
        entryPath: '/admin/tham-dinh & /thong-ke-dieu-hanh',
        prerequisite: 'Hồ sơ các đơn vị đã được rà soát K_KiemTra và thẩm định cấp Trường.',
        coreSteps: [
          'Kiểm tra tỷ lệ đơn vị Đạt & khóa trên thanh Tiến độ thẩm định hồ sơ toàn trường.',
          'Xuất bộ biểu tổng hợp HD07 toàn Trường tại /admin/tham-dinh và các tệp phân tích chuyên đề tại /thong-ke-dieu-hanh.',
          'Trình Ban Giám hiệu và Hiệu trưởng (President) xem xét, phê duyệt trên hệ thống số liệu trực tuyến.'
        ],
        primaryHref: '/thong-ke-dieu-hanh',
        primaryLabel: 'Mở thống kê điều hành',
        secondaryHref: '/admin/tham-dinh',
        secondaryLabel: 'Xuất tổng hợp HD07'
      },
      tasks: [
        {
          number: 1,
          title: 'Tác vụ 1: Xuất báo cáo Excel thông minh theo đúng phạm vi lọc',
          purpose: 'Cung cấp ngay tệp Excel chuẩn hóa cho từng khối đơn vị, nhóm đơn vị so sánh hoặc toàn Trường.',
          steps: [
            'Tại Trang chủ tổng quan hoặc Thống kê điều hành, chọn Khối đơn vị hoặc tick chọn các đơn vị cần trích xuất.',
            'Bấm nút Xuất Excel ở góc phải bảng chuyên đề đang mở (Lộ trình 2026–2031, Nhân lực & VTVL, Khối lượng B1–B2, Tiến độ & K1–K6, Bảng tổng hợp đơn vị).',
            'Tệp .xlsx tải về tự động giữ đúng phạm vi đơn vị/mã VTVL đang lọc kèm hàng Tổng cộng và hàng Tổng từng đơn vị.'
          ],
          result: 'Số liệu báo cáo trình Ban Giám hiệu khớp 100% với dữ liệu trực tuyến trên PostgreSQL.',
          actionHref: '/thong-ke-dieu-hanh',
          actionLabel: 'Xuất báo cáo chuyên đề'
        }
      ],
      diagramCaption: 'Quy trình tổng hợp hồ sơ Đề án cấp Trường trình Hiệu trưởng (President)',
      mermaidCode: MERMAID_ADMIN,
      flowNodes: FLOW_ADMIN,
      troubleshooting: [
        { situation: 'Tình huống 1: Tệp Excel xuất ra chỉ có một số đơn vị thay vì toàn Trường', cause: 'Đang bật bộ lọc Khối đơn vị hoặc đang tick chọn so sánh đơn vị trong nút xổ xuống.', solution: 'Chọn lại Tất cả khối đơn vị / Xóa lọc để xuất trọn 38 đơn vị toàn Trường.' },
        { situation: 'Tình huống 2: Muốn cập nhật tức thì số liệu đơn vị vừa lưu', cause: 'Bộ đệm đọc nhanh (60 giây) đang giữ phiên bản gần nhất.', solution: 'Bấm nút Làm mới ở góc phải thanh bộ lọc để nạp trực tiếp từ PostgreSQL.' }
      ]
    },
    {
      id: '4.4',
      chapterId: 'ch-4',
      chapterLabel: '4. Phòng Tổ chức - Nhân sự và Ban Giám hiệu',
      title: '4.4 Điều hành và tra cứu toàn trường dành cho Ban Giám hiệu',
      description: 'Hướng dẫn sử dụng 5 phân hệ điều hành chỉ đọc của Ban Giám hiệu: Tổng quan toàn trường, Thống kê điều hành (lộ trình 2026–2031 có Người quy đổi PP2), Phiếu công việc, Sơ đồ VTVL và Cơ cấu nhân lực.',
      intro: 'Tài khoản Ban Giám hiệu (bgh) được thiết kế chuyên biệt với 5 mục điều hướng tinh gọn ở chế độ chỉ xem an toàn (không làm thay đổi dữ liệu gốc), tối ưu hiển thị 100% bề ngang màn hình không cần cuộn ngang trên cả máy tính, máy tính bảng và điện thoại.',
      quickAction: {
        entryPath: '5 phân hệ Điều hành Ban Giám hiệu',
        prerequisite: 'Đăng nhập tài khoản thuộc nhóm quyền Ban Giám hiệu (bgh) hoặc Quản trị viên (admin).',
        coreSteps: [
          'Tổng quan toàn trường (/): Theo dõi tiến độ thẩm định 5 bước và bảng đối chiếu 38 đơn vị.',
          'Thống kê điều hành (/thong-ke-dieu-hanh): Phân tích 6 KPI, nhấp phóng to biểu đồ toàn màn hình và tra cứu bảng Lộ trình nhân sự 2026–2031 (10 cột có Người quy đổi PP2 & hàng Tổng đơn vị), tick so sánh nhiều đơn vị.',
          'Tra cứu chi tiết theo đơn vị tại 3 phân hệ: Quản lý phiếu công việc toàn trường (/bgh/phieu-cong-viec), Sơ đồ VTVL toàn trường (/bgh/so-do-vtvl) và Biểu đồ cơ cấu nhân lực (/bgh/co-cau-nhan-luc).'
        ],
        primaryHref: '/thong-ke-dieu-hanh',
        primaryLabel: 'Mở thống kê điều hành',
        secondaryHref: '/bgh/phieu-cong-viec',
        secondaryLabel: 'Tra cứu phiếu toàn trường'
      },
      tasks: [
        {
          number: 1,
          title: 'Tác vụ 1: Phân tích Lộ trình nhân sự 2026–2031 và so sánh nhiều đơn vị',
          purpose: 'Giúp Ban Giám hiệu nhìn rõ bức tranh tổng thể toàn Trường đồng thời đi sâu đối chiếu từng vị trí việc làm theo từng năm.',
          steps: [
            'Mở Thống kê điều hành (/thong-ke-dieu-hanh): Mặt phẳng trên hiển thị 6 KPI chiến lược và 3 biểu đồ (bấm vào bất kỳ biểu đồ nào để mở popup phóng to toàn màn hình).',
            'Tại mặt phẳng dưới (mặc định mở Lộ trình nhân sự 2026–2031 → Bảng chi tiết 10 cột): Đối chiếu liên tiếp Hiện có 2026 (D1) → Người quy đổi PP2 → Nhu cầu 2026 (C3) → Nhu cầu 2027–2031 (D2); mỗi đơn vị đều có hàng Tổng đơn vị ngay trên danh sách VTVL chi tiết.',
            'Bấm nút Đơn vị thuộc khối để tick chọn 2 hoặc nhiều đơn vị đặt cạnh nhau so sánh trực tiếp; khi cuộn xuống, thanh bộ lọc, 5 tab chuyên đề và dòng tiêu đề bảng đều đứng yên cố định.'
          ],
          result: 'Ban Giám hiệu nắm bắt chính xác chênh lệch giữa nhân sự hiện có, định mức quy đổi PP2 và nhu cầu dự báo đến năm 2031.',
          actionHref: '/thong-ke-dieu-hanh',
          actionLabel: 'Phân tích lộ trình 2026–2031'
        },
        {
          number: 2,
          title: 'Tác vụ 2: Tra cứu Phiếu công việc, Sơ đồ VTVL và Biểu đồ cơ cấu nhân lực toàn trường',
          purpose: 'Kiểm tra thực chất nhiệm vụ, sản phẩm đầu ra và cơ cấu tổ chức của bất kỳ đơn vị nào ở chế độ chỉ đọc.',
          steps: [
            'Mở Quản lý phiếu công việc toàn trường (/bgh/phieu-cong-viec): Chọn đơn vị để xem danh sách nhiệm vụ (mặc định thu gọn gọn gàng); bấm mở từng nhiệm vụ để xem các công việc thụt lề rõ ràng gồm VTVL (Mã – Tên), Sản phẩm đầu ra, Số lượng SP × phút/SP và Số giờ/năm.',
            'Mở Sơ đồ VTVL toàn trường (/bgh/so-do-vtvl): Chọn đơn vị để xem cây phân cấp vị trí việc làm và đầu việc dự kiến.',
            'Mở Biểu đồ cơ cấu nhân lực (/bgh/co-cau-nhan-luc): Mở vào hiển thị sẵn tổng hợp Toàn trường và có bộ lọc chọn xem riêng từng đơn vị.'
          ],
          result: 'Truy xuất minh bạch từ chỉ tiêu toàn Trường xuống từng nhiệm vụ, vị trí việc làm và sản phẩm đầu ra.',
          actionHref: '/bgh/co-cau-nhan-luc',
          actionLabel: 'Xem cơ cấu nhân lực'
        }
      ],
      diagramCaption: 'Không gian 5 phân hệ điều hành và phân tích dữ liệu dành cho Ban Giám hiệu',
      mermaidCode: MERMAID_ADMIN,
      flowNodes: FLOW_ADMIN,
      troubleshooting: [
        { situation: 'Tình huống 1: Mở Quản lý phiếu công việc hoặc Sơ đồ VTVL toàn trường thấy màn hình nhắc chọn đơn vị', cause: 'Theo thiết kế tối giản cho Ban Giám hiệu, 2 màn hình này để trống mặc định cho đến khi chọn một đơn vị cụ thể.', solution: 'Chọn đơn vị cần xem tại ô lọc Đơn vị trên thanh bộ lọc để hiển thị ngay dữ liệu.' },
        { situation: 'Tình huống 2: Muốn mở bung toàn bộ công việc của các nhiệm vụ trong đơn vị', cause: 'Danh sách nhiệm vụ mặc định ở chế độ Thu gọn để dễ quan sát tổng thể.', solution: 'Bấm nút Mở tất cả ở góc phải thanh tiêu đề đơn vị hoặc nhấp vào từng dòng nhiệm vụ.' }
      ]
    }
  ]
};
