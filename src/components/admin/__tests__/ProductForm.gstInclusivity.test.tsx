import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ProductForm } from "@/components/admin/ProductForm";

vi.mock("@/hooks/useMemberCategories", () => ({ useMemberCategories: () => ({ data: [{ key: "founder", name: "Founder Member", active: true }] }) }));

// Hook mocks — keep the form rendering deterministic and side-effect free.
vi.mock("@/hooks/useProductCategories", () => ({
  useProductCategories: () => ({ data: [{ id: "1", name: "Other" }] }),
}));
vi.mock("@/hooks/useUnitsOfMeasure", () => ({
  useUnitsOfMeasure: () => ({ data: [{ id: "1", name: "Each" }] }),
}));
vi.mock("@/hooks/useBookings", () => ({
  useCities: () => ({ data: ["Bengaluru"] }),
}));
vi.mock("@/hooks/useAdmin", () => ({
  useAdmin: () => ({ isAdmin: true, isSiteAdmin: false, assignedCities: [] }),
}));
vi.mock("@/hooks/useCorporateAccounts", () => ({
  useCorporateAccounts: () => ({ data: [] }),
}));
vi.mock("@/hooks/useVendors", () => ({
  useVendors: () => ({ data: [{ id: "v-1", name: "Acme Apparel", city: "Bengaluru" }] }),
}));
vi.mock("@/hooks/useCostPrice", () => ({
  useProductCostPrices: () => ({ data: new Map() }),
  useSetProductCostPrice: () => ({ mutateAsync: vi.fn() }),
  useCityCostPriceAccess: () => ({ data: {} }),
}));
// Avoid loading TipTap in tests; the editor's onChange is irrelevant here.
vi.mock("@/components/ui/rich-text-editor", () => ({
  RichTextEditor: ({ content }: any) => <div data-testid="rte">{content}</div>,
}));

function getPriceInput(): HTMLInputElement {
  const label = screen.getByText("Selling Price");
  const container = label.closest("div.rounded-lg") as HTMLElement;
  return container.querySelector('input[type="number"]') as HTMLInputElement;
}
function getInputByLabel(text: string): HTMLInputElement {
  const label = screen.getByText(text);
  const wrap = label.parentElement as HTMLElement;
  return wrap.querySelector("input") as HTMLInputElement;
}

/** Taxable items require a tax code before they can be saved. */
function fillHsnCode(value = "6110") {
  fireEvent.change(screen.getByPlaceholderText("e.g. 6110"), { target: { value } });
}

describe("ProductForm GST inclusivity invariant", () => {
  it("stores price as GST-inclusive even when entered as Excl. GST", async () => {
    const onSave = vi.fn();
    render(<ProductForm onSave={onSave} onCancel={() => {}} />);

    // 1. Fill required name
    const nameInput = getInputByLabel("Name") as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: "Test SKU" } });

    // 2. Set GST rate to 18 and give the taxable item its HSN code
    const gstInput = screen.getByPlaceholderText("18") as HTMLInputElement;
    fireEvent.change(gstInput, { target: { value: "18" } });
    fillHsnCode();

    // 3. Flip to Excl. GST — pick the switch inside the Selling Price block.
    const priceBlock = screen.getByText("Selling Price").closest("div.rounded-lg") as HTMLElement;
    const priceToggle = priceBlock.querySelector('[role="switch"]') as HTMLElement;
    fireEvent.click(priceToggle);

    // 4. Enter 100 as exclusive price
    const priceInput = getPriceInput();
    fireEvent.change(priceInput, { target: { value: "100" } });

    // 5. Save
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const payload = onSave.mock.calls[0][0];
    // Invariant: persisted price is inclusive → 100 * 1.18 = 118
    expect(payload.price).toBe(118);
    expect(payload.gst_rate).toBe(18);
  });

  it("stores entered value verbatim when in Incl. GST mode", async () => {
    const onSave = vi.fn();
    render(<ProductForm onSave={onSave} onCancel={() => {}} />);
    fireEvent.change(getInputByLabel("Name"), { target: { value: "X" } });
    fireEvent.change(screen.getByPlaceholderText("18"), { target: { value: "18" } });
    fillHsnCode();
    fireEvent.change(getPriceInput(), { target: { value: "118" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].price).toBe(118);
  });


  it("stores price unchanged when GST rate is 0 regardless of toggle", async () => {
    const onSave = vi.fn();
    render(<ProductForm onSave={onSave} onCancel={() => {}} />);
    fireEvent.change(getInputByLabel("Name"), { target: { value: "X" } });
    // gst_rate defaults to 0
    const priceBlock = screen.getByText("Selling Price").closest("div.rounded-lg") as HTMLElement;
    const priceToggle = priceBlock.querySelector('[role="switch"]') as HTMLElement;
    fireEvent.click(priceToggle); // flip to exclusive
    fireEvent.change(getPriceInput(), { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].price).toBe(500);
  });

  it("reopens and resaves a product without losing its saved vendor", async () => {
    const onSave = vi.fn();
    render(
      <ProductForm
        product={{
          id: "p-1",
          name: "Club Shirt",
          item_type: "product",
          category: "Other",
          unit_of_measure: "Each",
          price: 500,
          gst_rate: 0,
          vendor_id: "v-1",
        }}
        onSave={onSave}
        onCancel={() => {}}
      />,
    );

    expect(screen.getByText("Acme Apparel — Bengaluru")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].vendor_id).toBe("v-1");
  });
});

it("keeps category, price and configurable duration on a membership product", async () => {
 const onSave=vi.fn();render(<ProductForm product={{name:"Founder",item_type:"service",category:"Other",price:88500,gst_rate:0,member_category_key:"founder",membership_validity_months:6,membership_hours:0}} onSave={onSave} onCancel={()=>{}} />);
 fireEvent.click(screen.getByRole("button",{name:/^Save$/}));
 await waitFor(()=>expect(onSave).toHaveBeenCalled());
 expect(onSave.mock.calls[0][0]).toMatchObject({member_category_key:"founder",membership_validity_months:6,membership_hours:0,price:88500});
});
