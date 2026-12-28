import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import CatalogPage from "./CatalogPage";
import * as api from "../catalogApi";
vi.mock("../catalogApi", () => ({
  listProducts: vi.fn(), createProduct: vi.fn(), updateProduct: vi.fn(),
  deleteProduct: vi.fn(), previewImport: vi.fn(), confirmImport: vi.fn(),
}));
const product = {sku:"A1",name:"Headphones",category:"Audio",price_mad:100,stock:2,color:"Black",warranty_months:12,description:"",image_url:null,product_url:null};
beforeEach(() => { vi.resetAllMocks(); api.listProducts.mockResolvedValue({products:[product],categories:["Audio"]}); });
describe("catalog manager", () => {
  it("lists, filters and permits editing product facts", async () => {
    render(<CatalogPage />);
    await screen.findByText("Headphones");
    fireEvent.change(screen.getByPlaceholderText("SKU, name or category"), {target:{value:"head"}});
    await waitFor(() => expect(api.listProducts).toHaveBeenCalledWith({search:"head",category:"",stock:""}));
    fireEvent.click(screen.getByRole("button",{name:"Edit"}));
    fireEvent.change(screen.getByLabelText("Stock",{selector:"input"}),{target:{value:"4"}});
    api.updateProduct.mockResolvedValue({});
    fireEvent.click(screen.getByRole("button",{name:"Save product"}));
    await waitFor(() => expect(api.updateProduct).toHaveBeenCalledWith("A1",expect.objectContaining({stock:4})));
  });
  it("previews CSV without writing until explicitly confirmed", async () => {
    render(<CatalogPage />);
    await screen.findByText("Headphones");
    api.previewImport.mockResolvedValue({new:1,updated:0,total:1,token:"abc",products:[product]});
    api.confirmImport.mockResolvedValue({upserted:1});
    const file = {size:20,text:async () => "sku,name"};
    fireEvent.change(screen.getByLabelText("Choose CSV to preview"), {target:{files:[file]}});
    await screen.findByText("Import preview");
    expect(api.confirmImport).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button",{name:"Confirm import"}));
    await waitFor(() => expect(api.confirmImport).toHaveBeenCalledWith("sku,name","abc"));
  });
});
