# Atharv Alankar

**Jewellery billing, without the spreadsheet juggling.**

Atharv Alankar is a jewellery billing and business desk built for independent jewellery shops in India. It helps jewellers prepare detailed gold jewellery bills, manage customers, track payments, and download or print invoices from one place.

## What you can do

- **Create jewellery bills** with 24K, 22K, 18K and 14K purity options.
- **Calculate jewellery pricing** using gross and stone weights, gold rates, making charges, and additional charges.
- **Choose making-charge methods**: per gram, percentage, or fixed amount.
- **Manage GST treatment** while preparing a bill, subject to applicable tax rules and validations.
- **Save drafts** and come back to them before issuing.
- **Issue invoices** with financial-year-based numbering.
- **Manage customers** and keep their billing details handy.
- **Track payments**, including partial payments and balances due.
- **Download PDFs** or print A4 invoices.
- **View shop activity** from a dashboard.
- **Create regular service invoices** through the generic invoicing workflow.

## Built with

- React 19 and Vite
- Tailwind CSS
- Supabase (Auth, PostgreSQL, Row Level Security and database functions)
- React PDF

## Run locally

You'll need Node.js, npm, and a Supabase project for the app's backend.

1. Clone the repository:

   ```bash
   git clone https://github.com/vivz-git/Jewllers_invoice_SaaS.git
   cd Jewllers_invoice_SaaS
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Create a `.env.local` file in the project root:

   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-public-anon-key
   ```

   Use the public anon/publishable key for the frontend. Never put a Supabase service-role or secret key in a client-side environment file or commit it to Git.

4. Apply the database migrations to your intended development Supabase project. Make sure you are targeting a development or staging project, not production.

5. Start the app:

   ```bash
   npm run dev
   ```

   Vite will show the local address in your terminal, usually `http://localhost:5173`.

## Useful commands

```bash
npm test        # Run the test suite
npm run build   # Create a production build
npm run preview # Preview the production build locally
```

## A typical shop workflow

1. Create an account and fill in the **Business Profile**.
2. Add a customer, or select one already saved.
3. Start a new bill and add jewellery items, weights, purity, gold rate and making charges.
4. Review the totals and applicable tax treatment.
5. Save the bill as a draft, or issue it when all details are correct.
6. Download or print the invoice.
7. Record payments and keep track of the remaining balance.

## Before using it for live billing

This project is a work in progress. Tax treatment, exemption eligibility, invoice wording, GST details and statutory compliance should be reviewed with a qualified Indian tax professional before issuing real customer invoices.

Always verify shop and customer details, gold rates and calculations before issuing a bill.

## Not included in this version

Inventory and stock tracking, old-gold exchange/buyback workflows, weighing-scale integrations, and GST portal e-invoicing integrations are outside the current scope.

---

Made for the everyday work of a jewellery counter.
