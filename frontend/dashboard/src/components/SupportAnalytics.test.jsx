import {render, screen, within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {afterEach, expect, it, vi} from "vitest";
import SupportAnalytics from "./SupportAnalytics";
import * as api from "../analyticsApi";
vi.mock("../analyticsApi");
afterEach(()=>vi.resetAllMocks());

const data = {
  days:30,start:"2026-11-28T00:00:00Z",stop:"2026-12-28T00:00:00Z",
  containment:{eligible:10,contained:6,escalated:3,unclassified:1,rate:.6},
  error_conversations:1,
  csat:{positive:3,negative:1,total:4,rate:.75},
  first_human_reply:{handoffs:3,responded:2,unanswered:1,median_seconds:90,mean_seconds:90},
  resolution:{resolved:2,median_seconds:3600,mean_seconds:5400},
  failed_themes:{grouping:"exact",total:4,truncated:false,themes:[{topic:"Returns",count:3,conversations:2,reasons:{inquiry:2,thumbs_down:1}}]}
};

it("opens analytics, displays cohort counts and ranges, loads selected range",async()=>{
  api.fetchAnalytics.mockResolvedValue(data);
  const user = userEvent.setup();
  render(<SupportAnalytics/>);
  expect(api.fetchAnalytics).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button",{name:"Explore analytics"}));
  expect(await screen.findByText("60%")).toBeInTheDocument();
  expect(screen.getByText("75%")).toBeInTheDocument();
  expect(screen.getByText("1m 30s")).toBeInTheDocument();
  expect(within(screen.getByRole("table",{name:"Most frequent unresolved knowledge gaps"})).getByText("Returns")).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText("Analytics range"),"7");
  expect(api.fetchAnalytics).toHaveBeenLastCalledWith(7);
});

it("distinguishes zero counts from no denominator and unavailable timing",async()=>{
  api.fetchAnalytics.mockResolvedValue({...data,
    containment:{eligible:0,contained:0,escalated:0,unclassified:0,rate:null},
    csat:{positive:0,negative:0,total:0,rate:null},
    first_human_reply:{handoffs:0,responded:0,unanswered:0,median_seconds:null,mean_seconds:null},
    resolution:{resolved:0,median_seconds:null,mean_seconds:null},
    failed_themes:{grouping:"exact",total:0,truncated:false,themes:[]}});
  render(<SupportAnalytics/>);
  await userEvent.click(screen.getByRole("button",{name:"Explore analytics"}));
  expect(await screen.findByText("No unresolved knowledge gaps in this range.")).toBeInTheDocument();
  expect(screen.getAllByText("Not available")).toHaveLength(4);
});

it("shows errors and retries without changing existing weekly reports",async()=>{
  api.fetchAnalytics.mockRejectedValueOnce(new Error("Network unavailable")).mockResolvedValueOnce(data);
  render(<SupportAnalytics/>);
  await userEvent.click(screen.getByRole("button",{name:"Explore analytics"}));
  expect(await screen.findByRole("alert")).toHaveTextContent("Network unavailable");
  await userEvent.click(screen.getByRole("button",{name:"Retry analytics"}));
  expect(await screen.findByText("60%")).toBeVisible();
});

it("keeps metric definitions available without crowding the dashboard",async()=>{
  api.fetchAnalytics.mockResolvedValue(data);
  render(<SupportAnalytics/>);
  await userEvent.click(screen.getByRole("button",{name:"Explore analytics"}));
  await screen.findByText("60%");
  const explanation=screen.getByText(/This does not prove resolution/);
  const details=explanation.closest("details");
  expect(details).not.toHaveAttribute("open");
  await userEvent.click(screen.getByText("How metrics are calculated"));
  expect(details).toHaveAttribute("open");
});
