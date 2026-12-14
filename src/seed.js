// Generates fresh demo data relative to `now` so time-sensitive rules
// (past slots, <2h cancellation, >=2h cancellation, post-start completion)
// work reliably on first load and after Reset Demo.

export function createSeedState(now = Date.now()) {
  const MIN = 60 * 1000;
  const HOUR = 60 * MIN;

  const isoOffset = (ms) => new Date(now + ms).toISOString();

  const futureDayAt = (daysAhead, hour, minute = 0) => {
    const d = new Date(now + daysAhead * 24 * HOUR);
    d.setHours(hour, minute, 0, 0);
    if (d.getTime() <= now) {
      d.setTime(d.getTime() + 24 * HOUR);
    }
    return d.toISOString();
  };

  const members = [
    {
      id: 'M-1',
      name: 'Aarav Mehta',
      major: 'Computer Science',
      bio: 'Full-stack builder & competitive programmer.',
      avatarColor: '#4f46e5',
      startingCredits: 10,
    },
    {
      id: 'M-2',
      name: 'Priya Nair',
      major: 'Product Design',
      bio: 'UI/UX designer passionate about design systems.',
      avatarColor: '#0d9488',
      startingCredits: 10,
    },
    {
      id: 'M-3',
      name: 'Rohan Kulkarni',
      major: 'Audio Engineering',
      bio: 'Acoustic guitarist & music theory tutor.',
      avatarColor: '#d97706',
      startingCredits: 10,
    },
    {
      id: 'M-4',
      name: 'Ananya Sharma',
      major: 'Data Science',
      bio: 'Python, SQL, and applied statistics mentor.',
      avatarColor: '#db2777',
      startingCredits: 10,
    },
    {
      id: 'M-5',
      name: 'Kabir Verma',
      major: 'Literature & Media',
      bio: 'Technical writing, Spanish, and public speaking.',
      avatarColor: '#0284c7',
      startingCredits: 10,
    },
  ];

  const offers = [
    {
      id: 'OFF-1001',
      mentorId: 'M-1',
      title: 'React Hooks & State Patterns',
      category: 'Programming',
      level: 'Intermediate',
      duration: 60,
      creditCost: 3,
      description: 'Master useEffect, custom hooks, and predictable state management without bloat.',
      slots: [
        { id: 'OFF-1001-S1', startTime: isoOffset(-20 * MIN), bookedByBookingId: 'BK-1001' },
        { id: 'OFF-1001-S2', startTime: futureDayAt(1, 14, 0), bookedByBookingId: null },
        { id: 'OFF-1001-S3', startTime: futureDayAt(2, 16, 0), bookedByBookingId: null },
        { id: 'OFF-1001-S4', startTime: futureDayAt(4, 11, 0), bookedByBookingId: null },
      ],
      ratings: [
        { bookingId: 'SEED-R1', learnerId: 'M-3', score: 5 },
        { bookingId: 'SEED-R2', learnerId: 'M-4', score: 4 },
      ],
    },
    {
      id: 'OFF-1002',
      mentorId: 'M-2',
      title: 'Figma Design Systems from Scratch',
      category: 'Design',
      level: 'Intermediate',
      duration: 60,
      creditCost: 3,
      description: 'Build scalable tokens, variants, and auto-layout components in Figma.',
      slots: [
        { id: 'OFF-1002-S1', startTime: futureDayAt(1, 14, 0), bookedByBookingId: null },
        { id: 'OFF-1002-S2', startTime: futureDayAt(2, 10, 0), bookedByBookingId: null },
        { id: 'OFF-1002-S3', startTime: futureDayAt(3, 15, 0), bookedByBookingId: null },
      ],
      ratings: [
        { bookingId: 'SEED-R3', learnerId: 'M-1', score: 5 },
      ],
    },
    {
      id: 'OFF-1003',
      mentorId: 'M-3',
      title: 'Acoustic Guitar Fingerpicking Basics',
      category: 'Music',
      level: 'Beginner',
      duration: 30,
      creditCost: 2,
      description: 'Learn foundational Travis picking patterns and clean chord transitions.',
      slots: [
        { id: 'OFF-1003-S1', startTime: isoOffset(45 * MIN), bookedByBookingId: 'BK-1002' },
        { id: 'OFF-1003-S2', startTime: isoOffset(50 * MIN), bookedByBookingId: null },
        { id: 'OFF-1003-S3', startTime: futureDayAt(2, 18, 0), bookedByBookingId: null },
      ],
      ratings: [
        { bookingId: 'SEED-R4', learnerId: 'M-2', score: 5 },
      ],
    },
    {
      id: 'OFF-1004',
      mentorId: 'M-4',
      title: 'SQL Joins & Window Functions',
      category: 'Data & Math',
      level: 'Intermediate',
      duration: 60,
      creditCost: 4,
      description: 'Write clean analytical SQL queries using RANK, LAG, and CTEs.',
      slots: [
        { id: 'OFF-1004-S1', startTime: isoOffset(6 * HOUR), bookedByBookingId: 'BK-1003' },
        { id: 'OFF-1004-S2', startTime: futureDayAt(1, 17, 0), bookedByBookingId: null },
        { id: 'OFF-1004-S3', startTime: futureDayAt(3, 11, 0), bookedByBookingId: null },
      ],
      ratings: [
        { bookingId: 'SEED-R5', learnerId: 'M-5', score: 5 },
        { bookingId: 'SEED-R6', learnerId: 'M-1', score: 5 },
      ],
    },
    {
      id: 'OFF-1005',
      mentorId: 'M-5',
      title: 'Conversational Spanish for Beginners',
      category: 'Languages',
      level: 'Beginner',
      duration: 30,
      creditCost: 1,
      description: 'Everyday greetings, travel phrases, and pronunciation practice.',
      slots: [
        { id: 'OFF-1005-S1', startTime: isoOffset(-3 * HOUR), bookedByBookingId: 'BK-1004' },
        { id: 'OFF-1005-S2', startTime: futureDayAt(1, 10, 0), bookedByBookingId: null },
        { id: 'OFF-1005-S3', startTime: futureDayAt(4, 16, 0), bookedByBookingId: null },
      ],
      ratings: [
        { bookingId: 'SEED-R7', learnerId: 'M-2', score: 4 },
      ],
    },
    {
      id: 'OFF-1006',
      mentorId: 'M-1',
      title: 'Dynamic Programming Interview Prep',
      category: 'Programming',
      level: 'Advanced',
      duration: 60,
      creditCost: 5,
      description: 'Break down 1D/2D DP recurrence relations and memoization step by step.',
      slots: [
        { id: 'OFF-1006-S1', startTime: futureDayAt(2, 14, 0), bookedByBookingId: null },
        { id: 'OFF-1006-S2', startTime: futureDayAt(5, 15, 0), bookedByBookingId: null },
      ],
      ratings: [
        { bookingId: 'SEED-R8', learnerId: 'M-4', score: 5 },
      ],
    },
    {
      id: 'OFF-1007',
      mentorId: 'M-2',
      title: 'Wireframing & User Flows Workshop',
      category: 'Design',
      level: 'Beginner',
      duration: 30,
      creditCost: 2,
      description: 'Turn rough product ideas into clear user journeys and low-fi screens.',
      slots: [
        { id: 'OFF-1007-S1', startTime: futureDayAt(1, 11, 30), bookedByBookingId: null },
        { id: 'OFF-1007-S2', startTime: futureDayAt(3, 14, 0), bookedByBookingId: null },
      ],
      ratings: [],
    },
    {
      id: 'OFF-1008',
      mentorId: 'M-3',
      title: 'Music Theory: Chords & Progressions',
      category: 'Music',
      level: 'Intermediate',
      duration: 60,
      creditCost: 3,
      description: 'Understand circle of fifths, modal interchange, and songwriting harmony.',
      slots: [
        { id: 'OFF-1008-S1', startTime: futureDayAt(2, 19, 0), bookedByBookingId: null },
        { id: 'OFF-1008-S2', startTime: futureDayAt(5, 17, 0), bookedByBookingId: null },
      ],
      ratings: [
        { bookingId: 'SEED-R9', learnerId: 'M-5', score: 4 },
      ],
    },
    {
      id: 'OFF-1009',
      mentorId: 'M-4',
      title: 'Python Pandas Data Cleaning',
      category: 'Data & Math',
      level: 'Beginner',
      duration: 60,
      creditCost: 2,
      description: 'Handle missing values, merges, and groupby aggregations cleanly in Pandas.',
      slots: [
        { id: 'OFF-1009-S1', startTime: futureDayAt(1, 15, 0), bookedByBookingId: null },
        { id: 'OFF-1009-S2', startTime: futureDayAt(4, 10, 0), bookedByBookingId: null },
      ],
      ratings: [
        { bookingId: 'SEED-R10', learnerId: 'M-2', score: 5 },
      ],
    },
    {
      id: 'OFF-1010',
      mentorId: 'M-5',
      title: 'Technical Resume & Portfolio Review',
      category: 'Career & Writing',
      level: 'Beginner',
      duration: 30,
      creditCost: 1,
      description: 'Tighten bullet points, quantify impact, and make your projects stand out.',
      slots: [
        { id: 'OFF-1010-S1', startTime: futureDayAt(1, 12, 0), bookedByBookingId: null },
        { id: 'OFF-1010-S2', startTime: futureDayAt(2, 12, 0), bookedByBookingId: null },
      ],
      ratings: [
        { bookingId: 'SEED-R11', learnerId: 'M-1', score: 5 },
      ],
    },
    {
      id: 'OFF-1011',
      mentorId: 'M-4',
      title: 'Probability & Bayes Theorem Intuition',
      category: 'Data & Math',
      level: 'Advanced',
      duration: 60,
      creditCost: 4,
      description: 'Visualizing conditional probability, priors, and real-world inference.',
      slots: [
        { id: 'OFF-1011-S1', startTime: futureDayAt(3, 17, 0), bookedByBookingId: null },
        { id: 'OFF-1011-S2', startTime: futureDayAt(6, 11, 0), bookedByBookingId: null },
      ],
      ratings: [],
    },
    {
      id: 'OFF-1012',
      mentorId: 'M-1',
      title: 'Git Rebase, Cherry-Pick & Workflows',
      category: 'Programming',
      level: 'Beginner',
      duration: 30,
      creditCost: 1,
      description: 'Stop fearing merge conflicts and keep a clean commit history.',
      slots: [
        { id: 'OFF-1012-S1', startTime: futureDayAt(1, 16, 0), bookedByBookingId: null },
        { id: 'OFF-1012-S2', startTime: futureDayAt(3, 10, 0), bookedByBookingId: null },
      ],
      ratings: [
        { bookingId: 'SEED-R12', learnerId: 'M-5', score: 5 },
      ],
    },
    {
      id: 'OFF-1013',
      mentorId: 'M-5',
      title: 'Persuasive Pitching & Storytelling',
      category: 'Career & Writing',
      level: 'Intermediate',
      duration: 30,
      creditCost: 2,
      description: 'Structure hackathon demos and project pitches for maximum clarity.',
      slots: [
        { id: 'OFF-1013-S1', startTime: futureDayAt(2, 15, 0), bookedByBookingId: null },
        { id: 'OFF-1013-S2', startTime: futureDayAt(5, 14, 0), bookedByBookingId: null },
      ],
      ratings: [],
    },
    {
      id: 'OFF-1014',
      mentorId: 'M-2',
      title: 'Figma Auto-Layout Clinic (Popular)',
      category: 'Design',
      level: 'Advanced',
      duration: 60,
      creditCost: 3,
      description: 'Deep dive into responsive constraints, nested frames, and component props.',
      slots: [
        { id: 'OFF-1014-S1', startTime: futureDayAt(2, 11, 0), bookedByBookingId: 'BK-1005' },
      ],
      ratings: [
        { bookingId: 'SEED-R13', learnerId: 'M-4', score: 5 },
      ],
    },
  ];

  // Pre-seeded bookings so every demo scenario can be tested immediately
  const bookings = [
    {
      id: 'BK-1001',
      offerId: 'OFF-1001',
      slotId: 'OFF-1001-S1',
      learnerId: 'M-2',
      mentorId: 'M-1',
      skillTitle: 'React Hooks & State Patterns',
      startTime: isoOffset(-20 * MIN),
      endTime: isoOffset(40 * MIN),
      credits: 3,
      status: 'Booked',
      createdAt: isoOffset(-24 * HOUR),
      cancelledAt: null,
      completedAt: null,
      rating: null,
    },
    {
      id: 'BK-1002',
      offerId: 'OFF-1003',
      slotId: 'OFF-1003-S1',
      learnerId: 'M-2',
      mentorId: 'M-3',
      skillTitle: 'Acoustic Guitar Fingerpicking Basics',
      startTime: isoOffset(45 * MIN),
      endTime: isoOffset(75 * MIN),
      credits: 2,
      status: 'Booked',
      createdAt: isoOffset(-12 * HOUR),
      cancelledAt: null,
      completedAt: null,
      rating: null,
    },
    {
      id: 'BK-1003',
      offerId: 'OFF-1004',
      slotId: 'OFF-1004-S1',
      learnerId: 'M-2',
      mentorId: 'M-4',
      skillTitle: 'SQL Joins & Window Functions',
      startTime: isoOffset(6 * HOUR),
      endTime: isoOffset(7 * HOUR),
      credits: 4,
      status: 'Booked',
      createdAt: isoOffset(-10 * HOUR),
      cancelledAt: null,
      completedAt: null,
      rating: null,
    },
    {
      id: 'BK-1004',
      offerId: 'OFF-1005',
      slotId: 'OFF-1005-S1',
      learnerId: 'M-3',
      mentorId: 'M-5',
      skillTitle: 'Conversational Spanish for Beginners',
      startTime: isoOffset(-3 * HOUR),
      endTime: isoOffset(-2.5 * HOUR),
      credits: 1,
      status: 'Completed',
      createdAt: isoOffset(-30 * HOUR),
      cancelledAt: null,
      completedAt: isoOffset(-2 * HOUR),
      rating: null,
    },
    {
      id: 'BK-1005',
      offerId: 'OFF-1014',
      slotId: 'OFF-1014-S1',
      learnerId: 'M-5',
      mentorId: 'M-2',
      skillTitle: 'Figma Auto-Layout Clinic (Popular)',
      startTime: futureDayAt(2, 11, 0),
      endTime: futureDayAt(2, 12, 0),
      credits: 3,
      status: 'Booked',
      createdAt: isoOffset(-5 * HOUR),
      cancelledAt: null,
      completedAt: null,
      rating: null,
    },
  ];

  // Matching ledger entries so every member's balance reconciles exactly:
  // M-1: 10, M-2: 10 - 3 - 2 - 4 = 1, M-3: 10 - 1 = 9, M-4: 10, M-5: 10 + 1 - 3 = 8
  const ledger = [
    {
      id: 'TX-1001',
      memberId: 'M-2',
      type: 'booking',
      amount: -3,
      date: isoOffset(-24 * HOUR),
      bookingId: 'BK-1001',
      description: 'Booked "React Hooks & State Patterns"',
    },
    {
      id: 'TX-1002',
      memberId: 'M-2',
      type: 'booking',
      amount: -2,
      date: isoOffset(-12 * HOUR),
      bookingId: 'BK-1002',
      description: 'Booked "Acoustic Guitar Fingerpicking Basics"',
    },
    {
      id: 'TX-1003',
      memberId: 'M-2',
      type: 'booking',
      amount: -4,
      date: isoOffset(-10 * HOUR),
      bookingId: 'BK-1003',
      description: 'Booked "SQL Joins & Window Functions"',
    },
    {
      id: 'TX-1004',
      memberId: 'M-3',
      type: 'booking',
      amount: -1,
      date: isoOffset(-30 * HOUR),
      bookingId: 'BK-1004',
      description: 'Booked "Conversational Spanish for Beginners"',
    },
    {
      id: 'TX-1005',
      memberId: 'M-5',
      type: 'earning',
      amount: 1,
      date: isoOffset(-2 * HOUR),
      bookingId: 'BK-1004',
      description: 'Earned teaching "Conversational Spanish for Beginners"',
    },
    {
      id: 'TX-1006',
      memberId: 'M-5',
      type: 'booking',
      amount: -3,
      date: isoOffset(-5 * HOUR),
      bookingId: 'BK-1005',
      description: 'Booked "Figma Auto-Layout Clinic (Popular)"',
    },
  ];

  return {
    version: 1,
    activeMemberId: 'M-1',
    members,
    offers,
    bookings,
    ledger,
  };
}
