import { TechDocChapter, TechDocFlowNode } from './hcmute-techdoc-types';

const FLOW_OVERVIEW: TechDocFlowNode[] = [
  { id: 'f1', label: '1. Đăng nhập @hcmute.edu.vn', sublabel: 'Xác nhận đơn vị & vai trò', tone: 'main', targetDocId: '1.1', systemHref: '/login' },
  { id: 'f2', label: '2. Cán bộ kê khai phiếu', sublabel: 'Lập phiếu công việc cá nhân', tone: 'main', targetDocId: '2.1', systemHref: '/phieu-cong-viec' },
  { id: 'f3', label: '3. Lãnh đạo đơn vị duyệt', sublabel: 'Tự gộp A2/B1 & rà soát 10 biểu', tone: 'decision', targetDocId: '3.1', systemHref: '/phieu-don-vi' },
  { id: 'f4', label: '4. TCNS thẩm định & BGH', sublabel: 'Thẩm định 38 đơn vị & điều hành', tone: 'done', targetDocId: '4.4', systemHref: '/thong-ke-dieu-hanh' }
];

const FLOW_MERMAID = `flowchart TD
  A["1. Đăng nhập @hcmute.edu.vn"] --> B["2. Cán bộ kê khai phiếu công việc"]
  B --> C{"3. Lãnh đạo đơn vị xét duyệt"}
  C -- "Yêu cầu bổ sung" --> B
  C -- "Đạt (tự đưa vào A2 & B1)" --> D["4. Hoàn thiện 10 biểu A1–D2 gửi Phòng TCNS"]
  D --> E["5. Thẩm định cấp trường & Thống kê Ban Giám hiệu"]`;

export const TECHDOC_CH1: TechDocChapter = {
  id: 'ch-1',
  order: 1,
  title: '1. Khởi động và tổng quan',
  articles: [
    {
      id: '1.1',
      chapterId: 'ch-1',
      chapterLabel: '1. Khởi động và tổng quan',
      title: '1.1 Đăng nhập và tổng quan hệ thống',
      description: 'Đăng nhập bằng tài khoản @hcmute.edu.vn, làm quen giao diện tối giản toàn màn hình theo từng vai trò và thanh tài khoản cố định đáy Sidebar.',
      intro: 'Hệ thống Vị trí việc làm 360 giúp viên chức, Lãnh đạo đơn vị, Phòng Tổ chức - Nhân sự và Ban Giám hiệu thực hiện thống nhất Đề án Vị trí việc làm của Trường Đại học Công nghệ Kỹ thuật TP.HCM (HCM-UTE) trên 38 đơn vị hoạt động thuộc 6 khối đơn vị.',
      quickAction: {
        entryPath: '/login → /',
        prerequisite: 'Có tài khoản công vụ @hcmute.edu.vn thuộc danh sách 38 đơn vị hoạt động hoặc Ban Giám hiệu HCM-UTE.',
        coreSteps: [
          'Đăng nhập bằng tài khoản Google công vụ @hcmute.edu.vn hoặc mật khẩu nội bộ.',
          'Kiểm tra thông tin tài khoản, đơn vị và vai trò ghim cố định ở góc dưới bên trái thanh Sidebar.',
          'Theo dõi ngay trang chủ Tổng quan được cá nhân hóa gọn 1 màn hình theo đúng vai trò đang đăng nhập.'
        ],
        primaryHref: '/',
        primaryLabel: 'Mở trang chủ tổng quan',
        secondaryHref: '/phieu-cong-viec',
        secondaryLabel: 'Mở phiếu công việc cá nhân'
      },
      tasks: [
        {
          number: 1,
          title: 'Tác vụ 1: Đăng nhập và kiểm tra cụm tài khoản đáy Sidebar',
          purpose: 'Bảo đảm phiên làm việc gắn đúng email công vụ, đúng vai trò và đúng đơn vị trong 38 đơn vị HCM-UTE.',
          steps: [
            'Truy cập kekhaivtvl.hcmute.edu.vn và bấm Đăng nhập bằng Google (@hcmute.edu.vn).',
            'Quan sát góc dưới bên trái Sidebar (hoặc góc phải Header trên di động) để kiểm tra tên đơn vị và nhãn vai trò.',
            'Liên hệ Phòng Tổ chức - Nhân sự nếu tài khoản hiển thị sai đơn vị hoặc cần phân quyền Lãnh đạo/Thư ký đơn vị.'
          ],
          result: 'Phiên đăng nhập hợp lệ được duy trì an toàn trên PostgreSQL với đúng quyền hạn.',
          note: 'Không sử dụng email cá nhân ngoài tên miền @hcmute.edu.vn.',
          actionHref: '/login',
          actionLabel: 'Đi tới trang đăng nhập'
        },
        {
          number: 2,
          title: 'Tác vụ 2: Khai thác trang chủ Tổng quan tối giản theo vai trò',
          purpose: 'Hiển thị tập trung đúng số liệu và lối tắt cần thiết trên khung toàn màn hình không cuộn ngang.',
          steps: [
            'Với Cán bộ và Lãnh đạo đơn vị: Xem ngay 5 chỉ số KPI của đơn vị mình, thanh tiến độ thẩm định 4 bước và 4 nút lối tắt nghiệp vụ.',
            'Với Phòng TCNS và Ban Giám hiệu: Xem thanh Tiến độ thẩm định toàn trường (bấm trực tiếp từng bước để lọc) và Bảng tổng quan VTVL 38 đơn vị cố định 100% bề ngang.',
            'Sử dụng thanh Breadcrumb và cụm nút hành động góc phải Header để chuyển nhanh giữa các màn hình.'
          ],
          result: 'Quý Thầy/Cô nắm bắt ngay trạng thái hồ sơ và đi thẳng vào tác vụ trọng tâm chỉ với 1 lần nhấp.',
          actionHref: '/',
          actionLabel: 'Xem trang tổng quan'
        }
      ],
      diagramCaption: 'Sơ đồ luồng khởi động và tham gia quy trình VTVL 360',
      mermaidCode: FLOW_MERMAID,
      flowNodes: FLOW_OVERVIEW,
      troubleshooting: [
        { situation: 'Tình huống 1: Đăng nhập Google báo không thuộc hệ thống', cause: 'Email được chọn là Gmail cá nhân hoặc chưa có trong danh mục cán bộ.', solution: 'Đăng xuất, chọn đúng email @hcmute.edu.vn hoặc báo Phòng Tổ chức - Nhân sự bổ sung.' },
        { situation: 'Tình huống 2: Hiển thị sai đơn vị sau sắp xếp cơ cấu', cause: 'Tài khoản còn lưu mã đơn vị cũ trước khi chuẩn hóa 39 đơn vị.', solution: 'Nhắn Tổ thư ký hoặc Phòng Tổ chức - Nhân sự cập nhật mã đơn vị chuẩn.' }
      ]
    },
    {
      id: '1.2',
      chapterId: 'ch-1',
      chapterLabel: '1. Khởi động và tổng quan',
      title: '1.2 Bốn nhóm vai trò và phân quyền 360',
      description: 'Phân định rõ menu điều hướng tối giản và quyền thao tác của Cán bộ – Giảng viên, Lãnh đạo đơn vị, Phòng Tổ chức - Nhân sự và Ban Giám hiệu.',
      intro: 'Hệ thống áp dụng kiểm soát truy cập theo 4 vai trò (RBAC) đồng bộ từ giao diện Sidebar tới API và PostgreSQL, vừa tối giản mục thừa trên menu vừa giữ nguyên 100% tính năng nghiệp vụ.',
      quickAction: {
        entryPath: 'Menu nghiệp vụ tối giản theo 4 vai trò',
        prerequisite: 'Tài khoản được cấp một trong bốn vai trò: staff, unit_leader, admin hoặc bgh.',
        coreSteps: [
          'Cán bộ – Giảng viên (5 mục): Tổng quan đơn vị, Phiếu công việc cá nhân, Bảng tính 10 biểu đơn vị, Danh mục sản phẩm chuẩn, Hướng dẫn nghiệp vụ.',
          'Lãnh đạo đơn vị (6 mục / 2 nhóm): Tổng quan đơn vị, Quản lý phiếu đơn vị, Hồ sơ & bảng tính 10 biểu (7 tab) | Phiếu cá nhân, Tài khoản đơn vị, Hướng dẫn nghiệp vụ.',
          'Phòng TCNS (8 mục / 2 nhóm) & Ban Giám hiệu (5 mục điều hành chỉ đọc): Thống kê điều hành toàn trường, Thẩm định cấp trường, Tra cứu phiếu, Sơ đồ VTVL và Cơ cấu nhân lực.'
        ],
        primaryHref: '/phieu-cong-viec',
        primaryLabel: 'Mở nghiệp vụ cá nhân',
        secondaryHref: '/nghiep-vu-don-vi',
        secondaryLabel: 'Mở hồ sơ & bảng tính đơn vị'
      },
      tasks: [
        {
          number: 1,
          title: 'Tác vụ 1: Nhận diện menu tối giản và phạm vi dữ liệu từng vai trò',
          purpose: 'Giúp Quý Thầy/Cô thao tác gọn sạch, không bị rối bởi các mục menu trùng lặp hoặc ngoài thẩm quyền.',
          steps: [
            'Cán bộ (staff): Kê khai phiếu cá nhân; bản nháp được bảo mật riêng tư, xem chỉ đọc Bảng tính 10 biểu của đơn vị.',
            'Lãnh đạo đơn vị (unit_leader): Duyệt phiếu (tự động đưa vào A2 & B1), chỉnh sửa 10 biểu, quản lý tài khoản đơn vị và gửi thẩm định TCNS.',
            'Quản trị viên TCNS (admin) & Ban Giám hiệu (bgh): TCNS có toàn quyền thẩm định, quản trị 8 tab hệ thống; Ban Giám hiệu truy cập 5 phân hệ điều hành toàn trường ở chế độ chỉ xem an toàn.'
          ],
          result: 'Mỗi vai trò có không gian làm việc tinh gọn, rõ trách nhiệm và bảo toàn tuyệt đối dữ liệu gốc.',
          actionHref: '/',
          actionLabel: 'Xem menu điều hướng'
        }
      ],
      diagramCaption: 'Phân cấp quyền hạn 4 nhóm vai trò trên VTVL 360',
      mermaidCode: FLOW_MERMAID,
      flowNodes: FLOW_OVERVIEW,
      troubleshooting: [
        { situation: 'Tình huống 1: Không thấy mục Thẩm định cấp trường', cause: 'Phân hệ này chỉ dành cho tài khoản Phòng Tổ chức - Nhân sự.', solution: 'Thao tác tại Nghiệp vụ cá nhân hoặc Nghiệp vụ đơn vị theo đúng quyền hiện tại.' },
        { situation: 'Tình huống 2: Bảng tính 10 biểu báo chỉ xem', cause: 'Tài khoản đang mang quyền cán bộ (staff).', solution: 'Nếu thuộc Tổ thư ký đơn vị, đề nghị Trưởng đơn vị hoặc Phòng TCNS nâng quyền unit_leader.' }
      ]
    },
    {
      id: '1.3',
      chapterId: 'ch-1',
      chapterLabel: '1. Khởi động và tổng quan',
      title: '1.3 Sơ đồ luồng tổng thể từ B1 đến A1–D2',
      description: 'Cơ chế liên kết dữ liệu một chiều từ phiếu công việc cá nhân (B1, B2_CT) sang bộ 10 biểu A1–D2 và K_KiemTra.',
      intro: 'Mọi số liệu định lượng trong hệ thống đều bắt nguồn từ phiếu công việc đã duyệt và liên thông tự động lên các bảng tổng hợp, hạn chế tối đa nhập tay trùng lặp.',
      quickAction: {
        entryPath: 'B2_CT / B1 → A2 → C1–C3 → D1–D2',
        prerequisite: 'Đơn vị đã có danh mục nhiệm vụ A1 và vị trí việc làm C1.',
        coreSteps: [
          'Viên chức kê khai công việc gắn mã A1 và mã VTVL tại C1.',
          'Lãnh đạo duyệt phiếu để cộng dồn giờ công vào A2, B1 và B2_CT.',
          'Hệ thống quy đổi biên chế trên C2/C3, đối chiếu D1/D2 và chấm điểm K_KiemTra.'
        ],
        primaryHref: '/bang-tinh?sheet=A1',
        primaryLabel: 'Mở bảng tính 10 biểu',
        secondaryHref: '/huong-dan?doc=5.1',
        secondaryLabel: 'Xem sơ đồ chi tiết'
      },
      tasks: [
        {
          number: 1,
          title: 'Tác vụ 1: Hiểu luồng liên thông từ phiếu sang bảng tính',
          purpose: 'Tránh sửa tay đè lên công thức tổng hợp gây sai lệch nguồn kiểm chứng.',
          steps: [
            'Chuẩn hóa danh mục gốc tại Biểu A1 (Nhiệm vụ) và Biểu C1 (VTVL cụ thể).',
            'Duyệt phiếu cá nhân (B2_CT) để hệ thống tự cộng giờ quy đổi vào Biểu A2 và B1.',
            'Rà soát cân đối quỹ giờ 1.904 giờ/năm trên D1, D2 và kiểm tra K_KiemTra đạt 6/6.'
          ],
          result: 'Số liệu 10 biểu đồng bộ tuyệt đối và truy xuất được ngược về từng phiếu gốc.',
          note: 'Thu hồi duyệt một phiếu sẽ tự động trừ phần giờ công tương ứng khỏi A2/B1.',
          actionHref: '/bang-tinh?sheet=A2',
          actionLabel: 'Mở Biểu A2_CongViec'
        }
      ],
      diagramCaption: 'Chuỗi liên kết dữ liệu khép kín từ phiếu B1/B2_CT sang 10 biểu A1–D2',
      mermaidCode: FLOW_MERMAID,
      flowNodes: FLOW_OVERVIEW,
      troubleshooting: [
        { situation: 'Tình huống 1: Đã duyệt phiếu nhưng muốn kiểm tra dòng đã vào A2/B1 chưa', cause: 'Hệ thống tự động đưa phiếu vào Biểu A2 & B1 ngay khi bấm Duyệt phiếu.', solution: 'Mở Quản lý phiếu đơn vị → tab Đã duyệt & đưa vào Biểu A2 & B1 để kiểm tra nhãn trạng thái xanh.' },
        { situation: 'Tình huống 2: Lệch tổng giờ giữa Biểu B1 và Biểu D1', cause: 'Chưa phân bổ đủ tỷ trọng thời gian nhân sự trên D1.', solution: 'Kiểm tra lại từng dòng nhân sự ở D1_NhanLuc bảo đảm khớp quỹ giờ đơn vị.' }
      ]
    },
    {
      id: '1.4',
      chapterId: 'ch-1',
      chapterLabel: '1. Khởi động và tổng quan',
      title: '1.4 Hướng dẫn bắt đầu theo vai trò',
      description: 'Lối tắt giúp từng nhóm đối tượng mở đúng bài hướng dẫn trọng tâm ngay lần truy cập đầu tiên.',
      intro: 'Quý Thầy/Cô chọn đúng nhóm vai trò công tác hiện tại để thực hiện nhanh quy trình mà không mất thời gian tìm kiếm.',
      quickAction: {
        entryPath: 'Chọn đúng vai trò công tác',
        prerequisite: 'Xác định vai trò chính là Cán bộ kê khai, Lãnh đạo đơn vị, Phòng TCNS hay Ban Giám hiệu.',
        coreSteps: [
          'Cán bộ, giảng viên: Đọc Chương 2 (bài 2.1) và mở ngay Phiếu công việc cá nhân.',
          'Lãnh đạo / Tổ thư ký đơn vị: Đọc Chương 3 (bài 3.1) để duyệt phiếu và hoàn thiện 10 biểu tại Hồ sơ & bảng tính 10 biểu.',
          'Phòng TCNS & Ban Giám hiệu: Đọc Chương 4 (bài 4.1 cho TCNS, bài 4.4 cho Ban Giám hiệu) để thẩm định và xem Thống kê điều hành.'
        ],
        primaryHref: '/huong-dan?doc=2.1',
        primaryLabel: 'Hướng dẫn Cán bộ & Lãnh đạo',
        secondaryHref: '/huong-dan?doc=4.4',
        secondaryLabel: 'Hướng dẫn Ban Giám hiệu'
      },
      tasks: [
        {
          number: 1,
          title: 'Tác vụ 1: Chọn lộ trình thao tác theo nhiệm vụ được giao',
          purpose: 'Đưa Quý Thầy/Cô tới đúng màn hình nghiệp vụ ngay lập tức.',
          steps: [
            'Mở bài 2.1 nếu Quý Thầy/Cô kê khai đầu việc cá nhân kỳ 2025–2026.',
            'Mở bài 3.1 nếu Quý Thầy/Cô duyệt phiếu và kiểm tra hồ sơ Khoa, Phòng, Viện, Trung tâm.',
            'Mở bài 4.1 (Phòng TCNS) hoặc bài 4.4 (Ban Giám hiệu) để thẩm định và phân tích lộ trình nhân sự 2026–2031 toàn Trường.'
          ],
          result: 'Hoàn thành đúng quy trình từ bước đầu và hạn chế lỗi khi nộp hồ sơ.',
          actionHref: '/phieu-cong-viec',
          actionLabel: 'Bắt đầu thao tác ngay'
        }
      ],
      diagramCaption: 'Điều hướng nhanh tới quy trình 4 vai trò HCM-UTE',
      mermaidCode: FLOW_MERMAID,
      flowNodes: FLOW_OVERVIEW,
      troubleshooting: [
        { situation: 'Tình huống 1: Chưa rõ đơn vị đã mở danh mục VTVL chuẩn hay chưa', cause: 'Tổ thư ký đơn vị đang hoàn tất Biểu A1 và C1.', solution: 'Mở Tạo phiếu công việc để kiểm tra danh sách Mã VTVL hoặc hỏi Tổ thư ký đơn vị.' },
        { situation: 'Tình huống 2: Cần in tài liệu hướng dẫn để họp đơn vị', cause: 'Cần bản giấy đồng bộ cho buổi triển khai.', solution: 'Bấm Xuất PDF ngay trên thanh công cụ để tải/in bản A4 chuẩn HCM-UTE.' }
      ]
    }
  ]
};
