import {render,screen,fireEvent,waitFor} from "@testing-library/react";
import {vi,it,expect,afterEach} from "vitest";
import ProductCards from "./ProductCards";
import OrderTracking from "./OrderTracking";
afterEach(()=>vi.unstubAllGlobals());
it("renders catalog metadata as related and refuses unsafe URLs",()=>{
  render(<ProductCards products={[{sku:"x",name:"Laptop",price_mad:100,stock:0,product_url:"javascript:alert(1)"}]}/>);
  expect(screen.getByText("Related catalog products")).toBeInTheDocument();
  expect(screen.getByText("100 MAD · Out of stock")).toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});
it("tracking uses a separate POST body, clears secret and shows manual status",async()=>{
  const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>({reference:"ORD-ABC",status:"processing"})});
  vi.stubGlobal("fetch",fetcher);
  render(<OrderTracking/>);
  fireEvent.click(screen.getByText("Track an order"));
  const token="pct_"+ "a".repeat(43);
  fireEvent.change(screen.getByLabelText("Private tracking token"),{target:{value:token}});
  fireEvent.submit(screen.getByLabelText("Private tracking token").closest("form"));
  await waitFor(()=>expect(screen.getByText("ORD-ABC")).toBeInTheDocument());
  expect(fetcher.mock.calls[0][0]).toBe("/orders/track");
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({token});
  expect(screen.getByLabelText("Private tracking token")).toHaveValue("");
});
