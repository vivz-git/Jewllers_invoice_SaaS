# Atharv Alankar — Calculation & Billing Specification (Phase 1)

> **Document Type:** Business Requirements & Mathematical Specification
> **Product Name:** Atharv Alankar (Short Name: Atharv)
> **Tagline:** Jewellery Billing & Business Desk
> **Target Jurisdiction:** India (Indian Retail Gold Jewellery Billing)  
> **Currency:** Indian Rupee (INR / ₹), Minor Units: Paise (1 Rupee = 100 Paise)  
> **Weight Units:** Grams (g), Precision: 3 Decimal Places (Milligrams / mg)

---

## 1. Introduction & Domain Primer

In the Indian retail gold jewellery trade, calculating the price of an ornament is substantially different from standard retail (`quantity × unit_price`). A gold ornament's price is derived from:
1. **The physical weight of the gold metal** (excluding gemstones, beads, enamels, and lac).
2. **The daily gold rate** corresponding to the specific purity (karatage) of the ornament.
3. **Labour / craftsman charges** ("making charges" or "value addition" / VA).
4. **Additional charges** (gemstones, pearls, hallmarking fees).
5. **Trade discounts** (if negotiated).
6. **Goods and Services Tax (GST)** applied at the prevailing statutory rate (presently 3% on precious metal jewellery in India).

This document establishes the authoritative mathematical rules for **JewelleryDesk**. Every business rule is classified as either:
- **[VERIFIED REQUIREMENT]**: Agreed product specification ready for implementation.
- **[ASSUMPTION — NEEDS CA/JEWELLER CONFIRMATION]**: Common industry convention requiring validation by a practising jeweller or Chartered Accountant before commercial deployment.

---

## 2. Weight Rules

### 2.1 Weight Components [VERIFIED REQUIREMENT]
Gold ornaments frequently incorporate precious/semi-precious stones, cubic zirconia (CZ), pearls, glass beads, or lac (wax filling in antique jewellery). The customer pays the gold rate **only on the net precious metal**, not on the stones.

For every line item, the system accepts two primary weight inputs:
1. **Gross Weight ($W_{\text{gross}}$)**: The total weight of the ornament as weighed on the certified jeweller scale, measured in grams to **three decimal places** (e.g., `18.500` g).
2. **Stone / Non-Metal Weight ($W_{\text{stone}}$)**: The weight of all non-metal inclusions, stones, beads, or enamel, measured in grams to **three decimal places** (e.g., `0.850` g). If the ornament is plain gold without stones, this value is `0.000` g.

### 2.2 Net Metal Weight Formula [VERIFIED REQUIREMENT]
$$\mathbf{W_{\text{net}} = W_{\text{gross}} - W_{\text{stone}}}$$

*Both input weights and the calculated net weight must retain exactly three decimal places (1 milligram = 0.001 g).*

### 2.3 Weight Validation Rules [VERIFIED REQUIREMENT]
The application must strictly enforce the following validations before allowing any calculation or database persistence:
- **Positive Gross Weight:** $W_{\text{gross}} > 0.000$ (an item cannot have zero or negative weight).
- **Non-Negative Stone Weight:** $W_{\text{stone}} \ge 0.000$.
- **Stone Weight Strictly Less Than Gross Weight:** $W_{\text{stone}} < W_{\text{gross}}$.
- **Positive Net Metal Weight:** $W_{\text{net}} > 0.000$.
- **Invalid Input Rejection:** Rejects `NaN`, `null`, `undefined`, non-numeric strings (e.g., `"12.abc"`), and values with more than 3 decimal places (must be rejected or rounded to 3 decimal places prior to processing).

---

## 3. Gold Purity & Metal Value

### 3.1 Purity Standards [VERIFIED REQUIREMENT]
Indian gold jewellery is hallmarked under Bureau of Indian Standards (BIS) specifications into standardized purities:

| Karat | Fineness (Furity Mark) | Typical Commercial Usage in India |
|---|---|---|
| **24K** | 999 (99.9%) or 995 (99.5%) | Gold bullion, pure coins, investment bars |
| **22K** | 916 (91.6%) | Traditional Indian wedding jewellery, chains, bangles |
| **18K** | 750 (75.0%) | Diamond-studded jewellery, lightweight modern designs |
| **14K** | 585 (58.5%) | Contemporary budget jewellery, daily wear rings |

### 3.2 Gold Rate Storage & Representation [VERIFIED REQUIREMENT]
- The shop configures the **daily board rate per gram** for each supported purity.
- Rates are stored as **integer paise per gram** to prevent floating-point drift.
  - *Example:* ₹7,150.00 per gram is stored as `715000` paise.
- **Rate Decoupling Rule:** The daily board rate is an entry rate for new bills. When a bill is created, the rate used is copied into the bill's line item and frozen. Modifying the shop's board rate tomorrow must **never** retroactively alter historical bills.

### 3.3 Metal Value Calculation [VERIFIED REQUIREMENT]
The metal value represents the base raw material cost of the precious metal:

$$\mathbf{V_{\text{metal}} = \text{roundHalfUp}\left(W_{\text{net}} \times R_{\text{gold}}\right)}$$

Where:
- $W_{\text{net}}$ = Net metal weight in grams (to 3 decimal places).
- $R_{\text{gold}}$ = Gold rate for that item's purity in paise per gram.
- $V_{\text{metal}}$ = Metal value in integer paise.
- $\text{roundHalfUp}(x)$ = Standard commercial half-up rounding (values $\ge 0.5$ round up to the next integer).

> [!CAUTION]
> **Distinction Warning:** The **Gold Rate** ($R_{\text{gold}}$, e.g. ₹7,150/g) is the price of the precious metal. The **Making Charge Rate** ($R_{\text{making}}$, e.g. ₹550/g) is the artisan's manufacturing fee. These are two completely distinct financial variables and must **never** be conflated or shared in formula expressions.

---

## 4. Making Charges (Manufacturing / Wastage / VA)

Making charges cover melting loss (traditionally called *wastage* or *tunda*), artisan labor, casting, and polishing. Indian jewellers quote making charges using one of three distinct modes.

The system must support all three modes on a per-item basis [VERIFIED REQUIREMENT]:

### Mode A: Per Gram ($\text{MC}_{\text{per\_gram}}$)
The making fee is charged as a flat rupee rate per gram of metal:

$$\mathbf{C_{\text{making}} = \text{roundHalfUp}\left(W_{\text{net}} \times R_{\text{making\_gram}}\right)}$$

Where:
- $W_{\text{net}}$ = Net metal weight in grams.
- $R_{\text{making\_gram}}$ = Making charge rate in **paise per gram** (e.g., ₹550/g = `55000` paise).
- $C_{\text{making}}$ = Total making charge in integer paise.

> [!NOTE]
> **[ASSUMPTION — NEEDS CA/JEWELLER CONFIRMATION #1]:**  
> In some regional markets (e.g. parts of Southern or Western India), some jewellers calculate per-gram making charges on **Gross Weight** rather than Net Weight when stone-setting labour is included in the making rate.  
> *Default MVP Rule:* Calculate on **Net Weight**. The system will flag this setting as configurable per shop upon accountant/jeweller confirmation.

### Mode B: Percentage of Metal Value ($\text{MC}_{\text{percentage}}$)
The making fee is charged as a percentage of the metal's intrinsic value (also termed "Value Addition" or "VA %"):

$$\mathbf{C_{\text{making}} = \text{roundHalfUp}\left(\frac{V_{\text{metal}} \times P_{\text{making}}}{10000}\right)}$$

Where:
- $V_{\text{metal}}$ = Calculated metal value in paise.
- $P_{\text{making}}$ = Making charge percentage stored in **basis points** ($1\% = 100\text{ bps}$, so $12.5\% = 1250\text{ bps}$).
- $C_{\text{making}}$ = Total making charge in integer paise.

### Mode C: Fixed Lump-Sum ($\text{MC}_{\text{fixed}}$)
For certain machine-crafted, die-stamped, or custom designer pieces, the jeweller charges a flat fee regardless of weight:

$$\mathbf{C_{\text{making}} = \text{Fixed Amount in Paise}}$$

*Validation Rule:* $C_{\text{making}} \ge 0$ in all modes (making charges can be ₹0 for promotional bullion sales, but can never be negative).

---

## 5. Other Charges and Discounts

### 5.1 Other Line-Item Charges [VERIFIED REQUIREMENT]
1. **Stone Charges ($C_{\text{stone}}$):** The price of gemstones, CZ diamonds, or beads, entered as a lump sum in integer paise (e.g., ₹2,500 = `250000` paise).
2. **Certification & Hallmarking Fees ($C_{\text{other}}$):** Government hallmarking fees (prescribed at ₹45 + GST per gold article) or third-party gemological certification fees (e.g., IGI/GIA diamond certificates). Entered in integer paise.

$$\mathbf{\text{Item Total (paise)} = V_{\text{metal}} + C_{\text{making}} + C_{\text{stone}} + C_{\text{other}}}$$

### 5.2 Bill-Level Discounts [VERIFIED REQUIREMENT]
Indian jewellery customers frequently negotiate a cash discount or round-off discount on the final bill. The MVP supports **Bill-Level Discounts** in two forms:
- **Fixed Rupee Discount:** A flat amount in paise (e.g. ₹1,405.00 off $\rightarrow$ `140500` paise).
- **Percentage Discount:** A percentage in basis points (e.g. 2.00% off $\rightarrow$ `200` basis points).

$$\mathbf{D = \begin{cases} 
\text{roundHalfUp}\left(\frac{\text{Subtotal} \times P_{\text{disc}}}{10000}\right) & \text{if percentage} \\
\min(\text{Fixed Discount}, \text{Subtotal}) & \text{if fixed} \\
0 & \text{if none}
\end{cases}}$$

*Underflow Prevention Rule:* The discount amount $D$ can **never** exceed the subtotal. The taxable base is strictly clamped to $\ge 0$.

---

## 6. Taxes and Invoice Totals

### 6.1 Order of Financial Calculations [VERIFIED REQUIREMENT]

```mermaid
flowchart TD
    A["Line Items Total (Metal + Making + Stone + Other)"] --> B["1. Bill Subtotal (Sum of all Line Items)"]
    B --> C["2. Less: Bill-Level Discount"]
    C --> D["3. Taxable Amount = Subtotal - Discount"]
    D --> E["4. GST Calculation (3% on Taxable Amount)"]
    E --> F{"Sale Location?"}
    F -- "Intra-State" --> G["CGST: 1.5% + SGST: 1.5%"]
    F -- "Inter-State" --> H["IGST: 3.0%"]
    G --> I["5. Exact Bill Total = Taxable Amount + Total Tax"]
    H --> I
    I --> J["6. Optional Cash Round-Off Adjustment"]
    J --> K["7. Final Payable Total"]
```

### 6.2 GST Mechanics in Indian Jewellery
Under Indian GST laws (Section 7 and 8 of the CGST Act):
- The supply of gold jewellery is treated as a **composite supply** where the principal supply is gold metal.
- Making charges and stone values form part of this composite supply and are taxed at the **same jewellery rate of 3%** (not at the 5% job-work / services rate).

#### Intra-State Sale (Shop State = Customer State):
$$\text{CGST Rate} = 1.50\% \quad (150\text{ basis points})$$
$$\text{SGST Rate} = 1.50\% \quad (150\text{ basis points})$$
$$\text{CGST Amount (paise)} = \text{roundHalfUp}\left(\frac{\text{Taxable Amount} \times 150}{10000}\right)$$
$$\text{SGST Amount (paise)} = \text{roundHalfUp}\left(\frac{\text{Taxable Amount} \times 150}{10000}\right)$$
$$\text{Total GST (paise)} = \text{CGST Amount} + \text{SGST Amount}$$

#### Inter-State Sale (Shop State $\neq$ Customer State):
$$\text{IGST Rate} = 3.00\% \quad (300\text{ basis points})$$
$$\text{IGST Amount (paise)} = \text{roundHalfUp}\left(\frac{\text{Taxable Amount} \times 300}{10000}\right)$$
$$\text{Total GST (paise)} = \text{IGST Amount}$$

> [!NOTE]
> **[ASSUMPTION — NEEDS CA/JEWELLER CONFIRMATION #2]:**  
> We assume standard 3% composite GST applies to finished jewellery sales. The tax engine must keep tax rates configurable (defaulting to 3.00%) rather than hardcoded, in case the shop operates under composition or tax rates are amended by the GST Council.

### 6.3 Monetary Rounding Rule [VERIFIED REQUIREMENT]
- **Storage Rule:** All monetary calculations maintain exact integer **paise**.
- **Rounding Step Rule:** At every multiplication or percentage step where fractional paise occur, the standard commercial **round-half-up** rule is applied:
  $$\text{roundHalfUp}(v) = \text{floor}(v + 0.5) \quad (\text{for } v \ge 0)$$
- **Cash Rupee Rounding Policy:**  
  In cash-driven retail transactions, jewellers often round the final payable bill to the nearest whole rupee (e.g. ₹98,367.04 $\rightarrow$ ₹98,367.00).  
  **Rule:** The system **must NOT** silently force-round every bill to a whole rupee. The exact paise amount ($\text{Taxable} + \text{GST}$) is the authoritative accounting value. The UI may provide an explicit, documented "Round off to nearest rupee" option that records the round-off amount as a distinct ledger line item (`round_off_paise`).

### 6.4 Legal & Tax Disclaimer [VERIFIED REQUIREMENT]
The application UI and all generated PDF bills must display a clear, permanent disclaimer:
> *"Tax rates and calculations are configured by the merchant. This application does not provide tax or legal advisory services. Merchants should consult their Chartered Accountant for GST compliance."*

---

## 7. Bill Lifecycle vs. Payment Tracking Architecture

To avoid the ambiguity identified in the previous generic invoice model, the lifecycle of a bill is cleanly decomposed into **Document Lifecycle** and **Financial Payment Tracking**:

### 7.1 Document Lifecycle (`bill_status`) [VERIFIED REQUIREMENT]
1. `draft`:
   - Work in progress at the counter while the customer selects ornaments.
   - Fully editable and deletable. No sequential bill number allocated.
2. `issued`:
   - Formally printed, saved, and handed to the customer.
   - **Strictly immutable:** Sequential bill number allocated atomically with row lock (`FOR UPDATE`), shop details, customer details, and gold rates frozen into snapshots.
   - Cannot be edited or deleted.
3. `cancelled`:
   - If a customer cancels an issued transaction, the bill is marked `cancelled` (voided) with an audit reason.
   - Preserves sequential numbering integrity for GST audit trails.

### 7.2 Payment Tracking (`payment_status`) [VERIFIED REQUIREMENT]
1. `unpaid`: Bill issued on store credit / pending settlement.
2. `partially_paid`: Advance or token amount received; remaining balance due.
3. `paid`: Fully settled. Records `payment_date` and `payment_mode` (`cash`, `upi`, `card`, `bank_transfer`, `split`).

---

## 8. Three Fully Worked Examples

### Example A: Plain Gold Ring (No Stones)
*A traditional 22K hallmarked plain gold wedding band with per-gram making charge and no stones.*

#### Inputs:
- Item: `22K Plain Gold Band`
- Purity: `22K (916)`
- Gross Weight ($W_{\text{gross}}$): `4.250` g
- Stone Weight ($W_{\text{stone}}$): `0.000` g
- 22K Gold Rate ($R_{\text{gold}}$): ₹7,200.00 / g (`720000` paise/g)
- Making Charge Mode: `per_gram` at ₹600.00 / g (`60000` paise/g)
- Stone Charges: ₹0
- Other Charges: ₹0
- Discount: None
- Tax Type: Intra-State (1.5% CGST + 1.5% SGST)

#### Step-by-Step Arithmetic:
1. **Net Weight:**
   $$W_{\text{net}} = 4.250 - 0.000 = \mathbf{4.250\text{ g}}$$
2. **Metal Value:**
   $$V_{\text{metal}} = 4.250 \times 720000 = \mathbf{3,060,000\text{ paise}}\quad (\text{₹30,600.00})$$
3. **Making Charge:**
   $$C_{\text{making}} = 4.250 \times 60000 = \mathbf{255,000\text{ paise}}\quad (\text{₹2,550.00})$$
4. **Item Total:**
   $$\text{Item Total} = 3060000 + 255000 + 0 + 0 = \mathbf{3,315,000\text{ paise}}\quad (\text{₹33,150.00})$$
5. **Bill Subtotal:** $\mathbf{3,315,000\text{ paise}}$ (₹33,150.00)
6. **Discount:** $0$ paise
7. **Taxable Amount:** $\mathbf{3,315,000\text{ paise}}$ (₹33,150.00)
8. **GST Calculation:**
   $$\text{CGST (1.50\%)} = \text{roundHalfUp}\left(\frac{3315000 \times 150}{10000}\right) = \mathbf{49,725\text{ paise}}\quad (\text{₹497.25})$$
   $$\text{SGST (1.50\%)} = \text{roundHalfUp}\left(\frac{3315000 \times 150}{10000}\right) = \mathbf{49,725\text{ paise}}\quad (\text{₹497.25})$$
   $$\text{Total GST} = 49725 + 49725 = \mathbf{99,450\text{ paise}}\quad (\text{₹994.50})$$
9. **Final Bill Total:**
   $$\text{Total} = 3315000 + 99450 = \mathbf{3,414,450\text{ paise}}\quad (\mathbf{\text{₹34,144.50}})$$
   *(If cash round-off to nearest rupee is applied: ₹34,145.00 with +₹0.50 round-off).*

---

### Example B: Stone-Studded Floral Bangle
*An 18K contemporary bangle with cubic zirconia / synthetic stones, percentage-based making charges, stone charges, and a 2% bill discount.*

#### Inputs:
- Item: `18K CZ Studded Bangle`
- Purity: `18K (750)`
- Gross Weight ($W_{\text{gross}}$): `15.600` g
- Stone Weight ($W_{\text{stone}}$): `2.100` g
- 18K Gold Rate ($R_{\text{gold}}$): ₹5,900.00 / g (`590000` paise/g)
- Making Charge Mode: `percentage` at `14.00%` (`1400` basis points)
- Stone Charges: ₹6,500.00 (`650000` paise)
- Other Charges (Hallmarking): ₹150.00 (`15000` paise)
- Bill Discount: `2.00%` (`200` basis points)
- Tax Type: Intra-State (1.5% CGST + 1.5% SGST)

#### Step-by-Step Arithmetic:
1. **Net Metal Weight:**
   $$W_{\text{net}} = 15.600 - 2.100 = \mathbf{13.500\text{ g}}$$
2. **Metal Value:**
   $$V_{\text{metal}} = 13.500 \times 590000 = \mathbf{7,965,000\text{ paise}}\quad (\text{₹79,650.00})$$
3. **Making Charge (14% of Metal Value):**
   $$C_{\text{making}} = \text{roundHalfUp}\left(\frac{7965000 \times 1400}{10000}\right) = \mathbf{1,115,100\text{ paise}}\quad (\text{₹11,151.00})$$
4. **Item Total:**
   $$\text{Item Total} = 7965000 (\text{metal}) + 1115100 (\text{making}) + 650000 (\text{stone}) + 15000 (\text{hallmark}) = \mathbf{9,745,100\text{ paise}}\quad (\text{₹97,451.00})$$
5. **Bill Subtotal:** $\mathbf{9,745,100\text{ paise}}$ (₹97,451.00)
6. **Bill Discount (2% of Subtotal):**
   $$D = \text{roundHalfUp}\left(\frac{9745100 \times 200}{10000}\right) = \text{roundHalfUp}(194902.00) = \mathbf{194,902\text{ paise}}\quad (\text{₹1,949.02})$$
7. **Taxable Amount:**
   $$\text{Taxable} = 9745100 - 194902 = \mathbf{9,550,198\text{ paise}}\quad (\text{₹95,501.98})$$
8. **GST Calculation:**
   $$\text{CGST (1.50\%)} = \text{roundHalfUp}\left(\frac{9550198 \times 150}{10000}\right) = \text{roundHalfUp}(143252.97) = \mathbf{143,253\text{ paise}}\quad (\text{₹1,432.53})$$
   $$\text{SGST (1.50\%)} = \text{roundHalfUp}\left(\frac{9550198 \times 150}{10000}\right) = \text{roundHalfUp}(143252.97) = \mathbf{143,253\text{ paise}}\quad (\text{₹1,432.53})$$
   $$\text{Total GST} = 143253 + 143253 = \mathbf{286,506\text{ paise}}\quad (\text{₹2,865.06})$$
9. **Final Bill Total:**
   $$\text{Total} = 9550198 + 286506 = \mathbf{9,836,704\text{ paise}}\quad (\mathbf{\text{₹98,367.04}})$$
   *(If cash round-off to nearest rupee is applied: ₹98,367.00 with -₹0.04 round-off).*

---

### Example C: Discounted Traditional Necklace (Planning Benchmark)
*Verification of our benchmark planning example: 22K necklace with per-gram making charge, stone charges, flat ₹1,405 discount, and 3% GST.*

#### Inputs:
- Item: `22K Traditional Gold Necklace`
- Purity: `22K (916)`
- Gross Weight ($W_{\text{gross}}$): `18.500` g
- Stone Weight ($W_{\text{stone}}$): `0.850` g
- 22K Gold Rate ($R_{\text{gold}}$): ₹7,150.00 / g (`715000` paise/g)
- Making Charge Mode: `per_gram` at ₹550.00 / g (`55000` paise/g)
- Stone Charges: ₹2,500.00 (`250000` paise)
- Other Charges: ₹0
- Fixed Discount: ₹1,405.00 (`140500` paise)
- Tax Type: Intra-State (1.5% CGST + 1.5% SGST)

#### Step-by-Step Arithmetic:
1. **Net Metal Weight:**
   $$W_{\text{net}} = 18.500 - 0.850 = \mathbf{17.650\text{ g}}$$
2. **Metal Value:**
   $$V_{\text{metal}} = 17.650 \times 715000 = \mathbf{12,619,750\text{ paise}}\quad (\text{₹1,26,197.50})$$
3. **Making Charge:**
   $$C_{\text{making}} = 17.650 \times 55000 = \mathbf{970,750\text{ paise}}\quad (\text{₹9,707.50})$$
   *(Notice: $55000$ paise/g is explicitly the making charge rate, completely independent of the $715000$ gold rate).*
4. **Item Total:**
   $$\text{Item Total} = 12619750 + 970750 + 250000 = \mathbf{13,840,500\text{ paise}}\quad (\text{₹1,38,405.00})$$
5. **Bill Subtotal:** $\mathbf{13,840,500\text{ paise}}$ (₹1,38,405.00)
6. **Fixed Discount:** $\mathbf{140,500\text{ paise}}$ (₹1,405.00)
7. **Taxable Amount:**
   $$\text{Taxable} = 13840500 - 140500 = \mathbf{13,700,000\text{ paise}}\quad (\text{₹1,37,000.00})$$
8. **GST Calculation:**
   $$\text{CGST (1.50\%)} = \text{roundHalfUp}\left(\frac{13700000 \times 150}{10000}\right) = \mathbf{205,500\text{ paise}}\quad (\text{₹2,055.00})$$
   $$\text{SGST (1.50\%)} = \text{roundHalfUp}\left(\frac{13700000 \times 150}{10000}\right) = \mathbf{205,500\text{ paise}}\quad (\text{₹2,055.00})$$
   $$\text{Total GST} = 205500 + 205500 = \mathbf{411,000\text{ paise}}\quad (\text{₹4,110.00})$$
9. **Final Bill Total:**
   $$\text{Total} = 13700000 + 411000 = \mathbf{14,111,000\text{ paise}}\quad (\mathbf{\text{₹1,41,110.00}})$$
   *(Comes out to an exact whole Rupee amount; round-off = ₹0.00).*

---

## 9. Comprehensive Test Cases Table

The following test matrix will be coded directly into `tests/jewelleryCalculations.test.js` during Phase 4:

| Test ID | Category | Inputs | Expected Output | Verification Purpose |
|---|---|---|---|---|
| **TC-W01** | Weight | Gross: `10.500`, Stone: `0.500` | Net: `10.000` g | Standard weight subtraction |
| **TC-W02** | Weight | Gross: `8.255`, Stone: `0.000` | Net: `8.255` g | Plain jewellery with 0 stones |
| **TC-W03** | Weight | Gross: `10.000`, Stone: `10.000` | Validation Error | Stone weight cannot equal gross weight |
| **TC-W04** | Weight | Gross: `5.000`, Stone: `6.000` | Validation Error | Stone weight cannot exceed gross weight |
| **TC-W05** | Weight | Gross: `-2.000`, Stone: `0.000` | Validation Error | Reject negative gross weight |
| **TC-W06** | Weight | Gross: `4.1234` | Rejected / 3 Decimals | Precision limit enforcement |
| **TC-M01** | Metal Value | Net: `10.000` g, Rate: `715000` paise | `7,150,000` paise (₹71,500) | Basic integer metal value |
| **TC-M02** | Metal Value | Net: `1.235` g, Rate: `712345` paise | `879,746` paise (rounded) | Exact rounding of fractional paise ($879746.075 \rightarrow 879746$) |
| **TC-MC01** | Making (Per Gram) | Net: `5.500` g, Rate: `45000` paise | `247,500` paise (₹2,475) | Per-gram labour calculation |
| **TC-MC02** | Making (Percent) | Metal: `1,000,000` paise, Bps: `1250` (12.5%) | `125,000` paise (₹1,250) | Percentage basis points labour |
| **TC-MC03** | Making (Fixed) | Fixed: `250,000` paise | `250,000` paise (₹2,500) | Fixed lump sum charge |
| **TC-D01** | Discount | Subtotal: `1,000,000`, Fixed: `50,000` | Taxable: `950,000` paise | Fixed discount deduction |
| **TC-D02** | Discount | Subtotal: `1,000,000`, Fixed: `1,200,000` | Taxable: `0` paise | Clamped: discount cannot exceed subtotal |
| **TC-TX01** | GST Intra-State | Taxable: `1,000,000` paise, Intra-State | CGST: `15,000`, SGST: `15,000`, Total: `1,030,000` | 1.5% + 1.5% split |
| **TC-TX02** | GST Inter-State | Taxable: `1,000,000` paise, Inter-State | IGST: `30,000`, Total: `1,030,000` | 3.0% IGST combined |
| **TC-TX03** | GST Rounding | Taxable: `9,550,198` paise | CGST: `143,253`, SGST: `143,253` | Half-up rounding on fractional paise |
| **TC-R01** | Rupee Round-Off | Exact: `3,414,450` paise (₹34,144.50) | Rounded: `3,414,500`, Round-Off: `+50` paise | Nearest rupee cash adjustment |
| **TC-R02** | Rupee Round-Off | Exact: `9,836,704` paise (₹98,367.04) | Rounded: `9,836,700`, Round-Off: `-4` paise | Negative round-off adjustment |

---

## 10. Open Questions for CA & Jeweller Sign-Off

The following items must be formally verified by the shop proprietor and a qualified Indian Chartered Accountant before commercial deployment:

1. **Making Charge Base on Studded Items:**  
   *Question:* When an item has both gold and stones, is the per-gram making charge calculated strictly on **Net Gold Weight** or on **Gross Weight**?  
   *Current Spec:* Net Gold Weight.
2. **PAN & Customer Identification Thresholds:**  
   *Question:* Under Indian Income Tax Rule 114B and Prevention of Money Laundering Act (PMLA), quoting customer PAN is mandatory for gold purchases exceeding ₹2,00,000 in cash or total value. Should the bill form enforce PAN input when total $\ge \text{₹2,00,000}$?  
   *Current Spec:* Soft warning banner in UI; field optional unless required.
3. **Cash Transaction Restrictions (Section 269ST):**  
   *Question:* Section 269ST of the Income Tax Act prohibits receiving cash of ₹2,00,000 or more from a person in a single day or for a single transaction. Should the payment tracking UI disallow recording cash payments $\ge \text{₹2,00,000}$?
4. **Hallmark Charge Treatment:**  
   *Question:* Is BIS hallmarking fee (typically ₹45/article) billed as a separate line item subject to 18% GST (as a service), or rolled into "Other Charges" subject to 3% composite GST as part of the jewellery supply?  
   *Current Spec:* Composite supply at 3% jewellery rate.
5. **Mandatory Cash Round-Off:**  
   *Question:* Should rupee round-off be enabled by default, or should digital payment transactions (UPI, cards) retain exact paise amounts?  
   *Current Spec:* Exact paise maintained in ledger; rupee round-off is a distinct, optional presentation setting.

---

> [!IMPORTANT]
> **Summary for Review:**  
> This specification establishes complete mathematical clarity for JewelleryDesk Phase 1.  
> Application source code, packages, and database migrations remain untouched. Once approved, Phase 2 (Git baseline preservation) and Phase 3 (Jewellery migrations) can proceed.

