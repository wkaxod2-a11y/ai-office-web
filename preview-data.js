/*
 * 디자인 미리보기용 예시 데이터 (?preview=1 에서만 사용)
 * 실제 대화 기록이 아닙니다. 네트워크를 타지 않습니다.
 */
window.AO_PREVIEW_ITEMS = [
  {
    id: 'pv-single-muse',
    message: '이번 주 스레드에서 제일 반응 좋았던 글 알려줘',
    source: 'web',
    status: 'done',
    reply: '12/08 감귤 글입니다. 좋아요 41 · 답글 9 · 저장 12로 이번 주 1위였어요.\n2위는 12/10 자녀 유전 글(좋아요 28)입니다. 두 글 모두 첫 줄이 경험담이라 반응이 붙었습니다.',
    created_at: '2026-12-12T06:51:00Z',
    replied_at: '2026-12-12T06:51:38Z',
    acked: true,
    meeting_id: null,
    topic: '이번 주 스레드 반응',
    turn_index: 1,
    max_turns: 1,
    turns_left: 0
  },
  {
    id: 'pv-single-pickle',
    message: '피클아, 오늘 쿠팡윙에서 확인할 것만 짚어줘.',
    source: 'pickle',
    status: 'done',
    reply: '출고 마감이 오늘 14시인 주문이 1건 있어요. 취소 요청 1건은 아직 미처리라 오전에 답을 달아야 하고, 정산 예정 금액은 12/15 입금입니다. 문의 2건은 모두 배송 관련이라 템플릿 답변으로 처리 가능합니다.',
    created_at: '2026-12-12T07:02:10Z',
    replied_at: '2026-12-12T07:03:05Z',
    acked: true,
    meeting_id: null,
    topic: '쿠팡윙 확인',
    turn_index: 1,
    max_turns: 1,
    turns_left: 0
  },
  {
    id: 'pv-meeting-t1',
    message: '[자동 회의 1/4] 내일 올릴 스레드 글 주제 3개\n\n내일 올릴 스레드 글 주제 3개',
    source: 'agent-room',
    status: 'done',
    reply: '1) 연말 카드 혜택, 나는 이렇게 정리했다\n2) 쿠팡 특가로 바꾼 주방 살림 3가지\n3) 미군부대 통근 10년, 아침 루틴\n\n저장·공유가 잘 되는 건 1번입니다. 숫자와 표가 들어가서 캡처로도 퍼져요.',
    created_at: '2026-12-12T07:10:00Z',
    replied_at: '2026-12-12T07:10:42Z',
    acked: true,
    meeting_id: 'pv-meeting-1',
    topic: '내일 올릴 스레드 글 주제 3개',
    turn_index: 1,
    max_turns: 4,
    turns_left: 3
  },
  {
    id: 'pv-meeting-t2',
    message: '[자동 회의 2/4] 내일 올릴 스레드 글 주제 3개\n\n【메타 뮤즈 직전 답변】\n1) 연말 카드 혜택, 나는 이렇게 정리했다…\n\n실행·기술·자동화 관점에서 검토하고, 바로 쓸 수 있는 구체안을 주세요.',
    source: 'pickle',
    status: 'done',
    reply: '1번으로 갑니다. 구성은 도입 1줄(카드값 보고 놀란 사람) → 표 3줄 → 저장 유도 1줄. 표는 캡처보다 이미지로 다시 만들어야 글자가 안 깨져요. 발행은 21시, 링크는 댓글에 따로 넣는 기존 규칙대로 하겠습니다.',
    created_at: '2026-12-12T07:10:55Z',
    replied_at: '2026-12-12T07:11:30Z',
    acked: false,
    meeting_id: 'pv-meeting-1',
    topic: '내일 올릴 스레드 글 주제 3개',
    turn_index: 2,
    max_turns: 4,
    turns_left: 2
  },
  {
    id: 'pv-meeting-t3',
    message: '[자동 회의 3/4] 내일 올릴 스레드 글 주제 3개\n\n【피클 AI 직전 답변】\n1번으로 갑니다. 구성은 도입 1줄…\n\n기획·카피·아이디어 관점에서 보완해 주세요.',
    source: 'agent-room',
    status: 'done',
    reply: '도입은 "이번 달 카드값, 처음으로 계산해봤다"로 갑니다. 표 항목은 혜택·실적·체감 3줄이면 충분하고, 마지막은 "너는 어디서 아꼈어?" 질문형이 좋아요. 저장 유도 문장은 조금 더 짧게.',
    created_at: '2026-12-12T07:11:45Z',
    replied_at: '2026-12-12T07:12:20Z',
    acked: true,
    meeting_id: 'pv-meeting-1',
    topic: '내일 올릴 스레드 글 주제 3개',
    turn_index: 3,
    max_turns: 4,
    turns_left: 1
  },
  {
    id: 'pv-meeting-t4',
    message: '[자동 회의 4/4] 내일 올릴 스레드 글 주제 3개\n\n【메타 뮤즈 직전 답변】\n도입은 "이번 달 카드값, 처음으로 계산해봤다"로 갑니다…\n\n마지막 턴입니다. 결론과 실행 순서를 3~6줄로 정리해 주세요.',
    source: 'pickle',
    status: 'pending',
    reply: null,
    created_at: '2026-12-12T07:12:35Z',
    replied_at: null,
    acked: false,
    meeting_id: 'pv-meeting-1',
    topic: '내일 올릴 스레드 글 주제 3개',
    turn_index: 4,
    max_turns: 4,
    turns_left: 0
  }
];
