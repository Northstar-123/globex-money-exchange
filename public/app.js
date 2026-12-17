const form = document.querySelector("#trackForm");
const message = document.querySelector("#message");
const result = document.querySelector("#result");
document.querySelector("#year").textContent = new Date().getFullYear();
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  message.textContent = "";
  result.classList.add("hidden");
  const button = form.querySelector("button");
  button.disabled = true; button.textContent = "Searching…";
  try {
    const response = await fetch("/api/track", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mtcn: form.mtcn.value, firstName: form.firstName.value })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to find transfer.");
    const t = data.transfer;
    result.replaceChildren();
    const title = document.createElement("h3"); title.textContent = "Transfer found";
    const status = document.createElement("span"); status.className = "status"; status.textContent = t.status;
    result.append(title, status);
    const fields = [
      ["MTCN", t.mtcn], ["Sender", t.senderFirstName], ["Receiver", t.receiverName],
      ["Sender Country", t.senderCountry], ["Received Country", t.receiverCountry || t.destinationCountry], ["Amount", `${Number(t.amount).toFixed(2)} ${t.currency}`],
      ["Last updated", t.updatedAt]
    ];
    const grid = document.createElement("div"); grid.className = "details";
    fields.forEach(([label, value]) => {
      const item = document.createElement("div"); item.className = "detail";
      const small = document.createElement("small"); small.textContent = label;
      const strong = document.createElement("strong"); strong.textContent = value;
      item.append(small, strong); grid.append(item);
    });
    result.append(grid); result.classList.remove("hidden");
  } catch (error) { message.textContent = error.message; message.className = "error"; }
  finally { button.disabled = false; button.innerHTML = 'Track transfer <span>→</span>'; }
});