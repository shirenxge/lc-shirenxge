"use strict";

const byId = (id) => document.getElementById(id);
const format = (number, digits = 1) => new Intl.NumberFormat("zh-CN", {
  minimumFractionDigits: digits,
  maximumFractionDigits: digits
}).format(number);

function readInputs(form, errorId) {
  const inputs = Array.from(form.querySelectorAll("input"));
  for (const input of inputs) {
    input.setAttribute("aria-invalid", String(!input.validity.valid));
  }
  const invalid = inputs.find((input) => !input.validity.valid);
  if (invalid) {
    const name = invalid.labels[0].firstChild.textContent.trim();
    byId(errorId).textContent = name + "须填入 " + invalid.min + " 至 " + invalid.max +
      " 的数值，步长为 " + invalid.step + "。";
    return null;
  }
  byId(errorId).textContent = "";
  return Object.fromEntries(inputs.map((input) => [input.name, input.valueAsNumber]));
}

function writeOutputs(values) {
  for (const [id, value] of Object.entries(values)) {
    byId(id).textContent = value;
  }
}

const flightForm = byId("flight-form");
const flightFields = ["hover-power", "disk", "ideal", "energy", "capacity"];

function renderFlight() {
  const input = readInputs(flightForm, "flight-error");
  const bar = byId("energy-usage");
  if (!input) {
    writeOutputs(Object.fromEntries(flightFields.map((id) => [id, "—"])));
    bar.style.width = "0%";
    byId("energy-status").textContent = "请修正输入后复算。";
    return;
  }
  const area = 6 * Math.PI * input.diameter ** 2 / 4;
  const thrust = input.mass * 9.80665;
  const ideal = thrust * Math.sqrt(thrust / (2 * input.density * area)) / 1000;
  const power = ideal / (input.fm * input.eta) + input.aux;
  const energy = power * (input.hover + input.factor * input.forward) / 60;
  const availableFraction = input.usable / 100 * (1 - input.reserve / 100);
  const dispatchEnergy = input.battery * availableFraction;
  const percent = 100 * energy / dispatchEnergy;
  const margin = dispatchEnergy - energy;
  writeOutputs({
    "hover-power": format(power), disk: format(area, 2),
    ideal: format(ideal), energy: format(energy), capacity: format(energy / availableFraction)
  });
  bar.style.width = Math.min(percent, 100) + "%";
  bar.classList.toggle("over", margin < 0);
  byId("energy-status").textContent = "任务占可调度电量 " + format(percent) + "%，" +
    (margin >= 0 ? "余量 " : "缺口 ") + format(Math.abs(margin)) + " kWh。";
}

const marketForm = byId("market-form");
const marketFields = ["unit-cost", "annual-flights", "annual-fixed", "break-even", "annual-margin"];

function renderMarket() {
  const input = readInputs(marketForm, "market-error");
  if (!input) {
    writeOutputs(Object.fromEntries(marketFields.map((id) => [id, "—"])));
    byId("market-status").textContent = "请修正输入后复算。";
    return;
  }
  const totalSlots = input.days * input.slots;
  const flights = totalSlots * input.availability / 100;
  const capital = input.investment * 10000;
  const residual = capital * input.residual / 100;
  const rate = input.rate / 100;
  const discount = (1 + rate) ** -input.life;
  const annualCapital = rate === 0
    ? (capital - residual) / input.life
    : (capital - residual * discount) * rate / (1 - discount);
  const fixed = annualCapital + input.fixed * 10000;
  const contribution = input.price - input.variable;
  const breakEven = contribution > 0 ? Math.ceil(fixed / contribution) : null;
  writeOutputs({
    "unit-cost": flights > 0 ? format(fixed / flights + input.variable, 0) : "—",
    "annual-flights": format(flights),
    "annual-fixed": format(fixed / 10000),
    "break-even": breakEven === null ? "—" : format(breakEven, 0),
    "annual-margin": format((flights * contribution - fixed) / 10000)
  });
  let message;
  if (breakEven === null) {
    message = "服务收入须高于可变成本，才可用架次贡献覆盖固定负担。";
  } else if (breakEven > totalSlots) {
    message = "在计划时隙范围内无法保本。保本需要约 " +
      format(breakEven / totalSlots * 100) + "% 的理论时隙。";
  } else {
    message = "至少实现 " + format(breakEven / totalSlots * 100) +
      "% 的理论时隙，才达到当前假设下的保本门槛。";
  }
  byId("market-status").textContent = flights === 0 ? "当前无架次，单位成本无定义。" + message : message;
}

const flightPresets = {
  base: {},
  dense: { density: 1 },
  heavy: { mass: 990 }
};

flightForm.addEventListener("input", renderFlight);
marketForm.addEventListener("input", renderMarket);
for (const [form, render] of [[flightForm, renderFlight], [marketForm, renderMarket]]) {
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("reset", () => queueMicrotask(render));
}
for (const button of document.querySelectorAll("[data-flight]")) {
  button.addEventListener("click", () => {
    flightForm.reset();
    for (const [key, value] of Object.entries(flightPresets[button.dataset.flight])) {
      flightForm.elements.namedItem(key).value = value;
    }
    renderFlight();
  });
}
for (const button of document.querySelectorAll("[data-market]")) {
  button.addEventListener("click", () => {
    marketForm.elements.namedItem("availability").value = button.dataset.market;
    renderMarket();
  });
}
renderFlight();
renderMarket();
