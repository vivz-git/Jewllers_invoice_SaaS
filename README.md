# InvoiceDesk

A simple, reliable invoice creation and payment-tracking web application for freelancers and small service businesses.

## Tech Stack
- **Frontend**: React 19, Vite, Tailwind CSS v4, React Router v7
- **Database & Auth**: Supabase PostgreSQL with Row Level Security (RLS)
- **Deployment**: Vercel

## Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Environment Variables
Copy `.env.example` to `.env.local` and add your Supabase credentials:
```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

### 3. Run Development Server
```bash
npm run dev
```

### 4. Run Tests
```bash
npm run test
```

### 5. Build for Production
```bash
npm run build
```

