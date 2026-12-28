import {getToken, signOut} from "./auth";
async function request(path, options = {}) {
  const response = await fetch("/admin/orders" + path, {...options, cache:"no-store",
    headers: {"Content-Type":"application/json", Authorization:"Bearer " + getToken()}});
  if (response.status === 401) signOut();
  if (!response.ok) throw Error("Unable to complete order request.");
  return response.json();
}
export const listOrders = () => request("").then(data => data.orders);
export const createOrder = status => request("", {method:"POST",body:JSON.stringify({status})});
export const updateOrder = (id,status) => request("/"+encodeURIComponent(id), {method:"PATCH",body:JSON.stringify({status})});
