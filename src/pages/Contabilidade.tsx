import { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";

export default function Contabilidade() {
  const [allMovements, setAllMovements] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMovement, setEditingMovement] = useState(null);

  const [type, setType] = useState("entrada");
  const [category, setCategory] = useState("seguros");
  const [description, setDescription] = useState("");
  const [obs, setObs] = useState("");
  const [value, setValue] = useState("");
  const [date, setDate] = useState("");

  const [mes, setMes] = useState("");
  const [ano, setAno] = useState(new Date().getFullYear());
  const [categoriaFiltro, setCategoriaFiltro] = useState("");
  const [tipoFiltro, setTipoFiltro] = useState("");

  async function loadMovements() {
    setLoading(true);
    const { data } = await supabase
      .from("accounting_movements")
      .select("*")
      .order("date", { ascending: true });

    if (data) setAllMovements(data);
    setLoading(false);
  }

  useEffect(() => {
    loadMovements();
  }, []);

  useEffect(() => {
    let filtered = [...allMovements];

    if (mes) {
      filtered = filtered.filter((m) => {
        const d = new Date(m.date);
        const mMes = String(d.getMonth() + 1).padStart(2, "0");
        const mAno = d.getFullYear();
        return mMes === mes && mAno === Number(ano);
      });
    }

    if (categoriaFiltro) {
      filtered = filtered.filter(
        (m) => m.category?.toLowerCase() === categoriaFiltro.toLowerCase()
      );
    }

    if (tipoFiltro) {
      filtered = filtered.filter((m) => m.type === tipoFiltro);
    }

    setMovements(filtered);
  }, [mes, ano, categoriaFiltro, tipoFiltro, allMovements]);

  const saldo = allMovements.reduce((acc, m) => {
    return m.type === "entrada" ? acc + Number(m.value) : acc - Number(m.value);
  }, 0);

  const totalEntradasMes = movements
    .filter((m) => m.type === "entrada")
    .reduce((acc, m) => acc + Number(m.value), 0);

  const totalSaidasMes = movements
    .filter((m) => m.type === "saida")
    .reduce((acc, m) => acc + Number(m.value), 0);

  const saldoMensal = totalEntradasMes - totalSaidasMes;

  function printMovements() {
    if (!mes) {
      window.alert("Seleciona o mês que pretendes imprimir.");
      return;
    }
    const rows = allMovements.filter((m) =>
      String(m.date).slice(0, 7) === `${ano}-${mes}` &&
      (!categoriaFiltro || m.category?.toLowerCase() === categoriaFiltro.toLowerCase()) &&
      (!tipoFiltro || m.type === tipoFiltro)
    );
    const entradas = rows.filter(m => m.type === "entrada").reduce((a, m) => a + Number(m.value), 0);
    const saidas = rows.filter(m => m.type === "saida").reduce((a, m) => a + Number(m.value), 0);
    const money = (n: number) => n.toLocaleString("pt-PT", { style: "currency", currency: "EUR" });
    const escape = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"}[c] || c));
    const periodo = new Date(Number(ano), Number(mes) - 1, 1).toLocaleDateString("pt-PT", {month: "long", year: "numeric"});
    const popup = window.open("", "_blank");
    if (!popup) {
      window.alert("Permite janelas pop-up para imprimir os movimentos.");
      return;
    }
    popup.document.open();
    popup.document.write(`<!doctype html><html lang="pt"><head><meta charset="utf-8"><title>Contabilidade - ${escape(periodo)}</title><style>
      @page { size: A4 portrait; margin: 12mm; }
      body { font: 11px Arial, sans-serif; color: #111; background: white; margin: 0; }
      h1 { font-size: 21px; margin-bottom: 4px; } h2 { font-size: 14px; }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; }
      th, td { border: 1px solid #bbb; padding: 6px; text-align: left; overflow-wrap: anywhere; }
      th { background: #eee; } thead { display: table-header-group; } tr { break-inside: avoid; }
      .money { text-align: right; } .totals { margin-top: 16px; line-height: 1.8; break-inside: avoid; }
      @media print { button { display: none; } }
    </style></head><body><h1>Contabilidade — Movimentos</h1><h2>${escape(periodo)}</h2>
    <p>Categoria: ${escape(categoriaFiltro || "Todas")} | Tipo: ${escape(tipoFiltro || "Entradas e saídas")} | ${rows.length} movimentos</p>
    <table><colgroup><col style="width:13%"><col style="width:10%"><col style="width:18%"><col style="width:24%"><col style="width:21%"><col style="width:14%"></colgroup><thead><tr><th>Data</th><th>Tipo</th><th>Categoria</th><th>Descrição</th><th>Observações</th><th class="money">Valor</th></tr></thead><tbody>
    ${rows.map(m => `<tr><td>${escape(String(m.date).slice(0,10).split("-").reverse().join("/"))}</td><td>${m.type === "entrada" ? "Entrada" : "Saída"}</td><td>${escape(m.category)}</td><td>${escape(m.description || "-")}</td><td>${escape(m.obs || "-")}</td><td class="money">${escape(money((m.type === "entrada" ? 1 : -1) * Number(m.value)))}</td></tr>`).join("") || '<tr><td colspan="6">Sem movimentos no período.</td></tr>'}
    </tbody></table><div class="totals">Entradas: ${escape(money(entradas))}<br>Saídas: ${escape(money(saidas))}<br><strong>Saldo dos movimentos: ${escape(money(entradas - saidas))}</strong></div>
    <button onclick="window.print()">Imprimir / Guardar PDF</button></body></html>`);
    popup.document.close();
    popup.focus();
    popup.setTimeout(() => popup.print(), 250);
  }

  async function saveMovement() {
    if (!value || !date) return;

    await supabase.from("accounting_movements").insert([
      {
        type,
        category: category.toLowerCase(),
        description,
        obs,
        value: Number(value),
        date,
      },
    ]);

    setModalOpen(false);
    resetForm();
    loadMovements();
  }

  async function updateMovement() {
    if (!editingMovement) return;

    await supabase
      .from("accounting_movements")
      .update({
        type,
        category: category.toLowerCase(),
        description,
        obs,
        value: Number(value),
        date,
      })
      .eq("id", editingMovement.id);

    setModalOpen(false);
    resetForm();
    loadMovements();
  }

  function resetForm() {
    setEditingMovement(null);
    setType("entrada");
    setCategory("seguros");
    setDescription("");
    setObs("");
    setValue("");
    setDate("");
  }

  function openEditModal(m) {
    setEditingMovement(m);
    setType(m.type);
    setCategory(m.category);
    setDescription(m.description || "");
    setObs(m.obs || "");
    setValue(m.value);
    setDate(m.date);
    setModalOpen(true);
  }

  // -----------------------------
  // BALANCETE CORRIGIDO
  // -----------------------------

  const categoriasFixas = [
    "seguros",
    "portagens",
    "combustivel",
    "outros",
    "cotas",
    "patrocinios",
    "despesas bancarias",
    "jantar",
    "aluguer",
    "manutencao",
    "estado e o.e.publicos",
    "equipamentos"
     ];

  const mesAtual = new Date().getMonth() + 1;
  const mesSelecionado = mes ? Number(mes) : mesAtual;
  const anoSelecionado = Number(ano);

  const balancete = {};
  categoriasFixas.forEach((c) => (balancete[c] = 0));

  allMovements.forEach((m) => {
    const d = new Date(m.date);
    const mAno = d.getFullYear();
    const mMes = d.getMonth() + 1;

    if (mAno !== anoSelecionado) return;
    if (mMes !== mesSelecionado) return;

    const valor = m.type === "entrada" ? Number(m.value) : -Number(m.value);
    balancete[m.category] += valor;
  });

  const acumuladoPorCategoria = {};
  categoriasFixas.forEach((c) => (acumuladoPorCategoria[c] = 0));

  allMovements.forEach((m) => {
    const d = new Date(m.date);
    const mAno = d.getFullYear();
    if (mAno !== anoSelecionado) return;

    const valor = m.type === "entrada" ? Number(m.value) : -Number(m.value);
    acumuladoPorCategoria[m.category] += valor;
  });

  const saldoMesBalancete = Object.values(balancete).reduce(
    (acc, v) => acc + v,
    0
  );

  const saldoAno = Object.values(acumuladoPorCategoria).reduce(
    (acc, v) => acc + v,
    0
  );

  return (
    <div className="p-6">

      <div className="bg-primary text-white p-6 rounded-lg shadow-md mb-6">
        <h2 className="text-xl font-bold">Saldo Atual</h2>
        <p className="text-3xl font-bold mt-2 text-secondary">
          {saldo.toFixed(2)} €
        </p>
      </div>

      <div className="bg-primary text-white p-6 rounded-lg shadow-md mb-6">
        <h2 className="text-xl font-bold">Totais do Mês</h2>

        <div className="mt-4 space-y-2">
          <p className="text-lg">
            <span className="font-semibold text-green-400">Entradas:</span>{" "}
            {totalEntradasMes.toFixed(2)} €
          </p>

          <p className="text-lg">
            <span className="font-semibold text-red-400">Saídas:</span>{" "}
            {totalSaidasMes.toFixed(2)} €
          </p>

          <p className="text-xl font-bold mt-2">
            <span className="text-secondary">Saldo Mensal:</span>{" "}
            {saldoMensal.toFixed(2)} €
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-4 mb-6">
        <select value={mes} onChange={(e) => setMes(e.target.value)} className="border p-2 rounded bg-white text-black">
          <option value="">Todos os meses</option>
          <option value="01">Janeiro</option>
          <option value="02">Fevereiro</option>
          <option value="03">Março</option>
          <option value="04">Abril</option>
          <option value="05">Maio</option>
          <option value="06">Junho</option>
          <option value="07">Julho</option>
          <option value="08">Agosto</option>
          <option value="09">Setembro</option>
          <option value="10">Outubro</option>
          <option value="11">Novembro</option>
          <option value="12">Dezembro</option>
        </select>

        <select value={ano} onChange={(e) => setAno(e.target.value)} className="border p-2 rounded bg-white text-black">
          <option value={2024}>2024</option>
          <option value={2025}>2025</option>
          <option value={2026}>2026</option>
        </select>

        <select value={categoriaFiltro} onChange={(e) => setCategoriaFiltro(e.target.value)} className="border p-2 rounded bg-white text-black">
          <option value="">Todas as categorias</option>
          <option value="seguros">Seguros</option>
          <option value="portagens">Portagens</option>
          <option value="combustivel">Combustível</option>
          <option value="outros">Outros</option>
          <option value="cotas">Cotas</option>
          <option value="patrocinios">Patrocínios</option>
          <option value="despesas bancarias">Despesas Bancárias</option>
          <option value="jantar">Jantar</option>
          <option value="aluguer">Aluguer</option>
          <option value="manutencao">Manutenção</option>
              <option value="estado e o.e.publicos">Estado e O.E.Publicos</option>
              <option value="equipamentos">Equipamentos</option>
          </select>

        <select value={tipoFiltro} onChange={(e) => setTipoFiltro(e.target.value)} className="border p-2 rounded bg-white text-black">
          <option value="">Entradas + Saídas</option>
          <option value="entrada">Só Entradas</option>
          <option value="saida">Só Saídas</option>
        </select>
      </div>

      <div className="flex flex-wrap gap-4 mb-6">
        <button onClick={() => { resetForm(); setType("entrada"); setModalOpen(true); }} className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded">
          Adicionar Entrada
        </button>

        <button onClick={() => { resetForm(); setType("saida"); setModalOpen(true); }} className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded">
          Adicionar Saída
        </button>
        <button type="button" onClick={printMovements} disabled={loading} className="bg-secondary text-primary px-4 py-2 rounded font-semibold disabled:opacity-50">
          Imprimir Movimentos
        </button>
      </div>

      <div className="bg-primary text-white p-6 rounded-lg shadow-md mb-6">
        <h2 className="text-xl font-bold mb-4">
          Balancete — Mês {mesSelecionado} ({ano})
        </h2>

        <p className="text-lg mb-2">
          <strong>Saldo do Mês:</strong>{" "}
          <span className={saldoMesBalancete >= 0 ? "text-green-400" : "text-red-400"}>
            {saldoMesBalancete.toFixed(2)} €
          </span>
        </p>

        <p className="text-lg mb-4">
          <strong>Saldo do Ano:</strong>{" "}
          <span className={saldoAno >= 0 ? "text-green-400" : "text-red-400"}>
            {saldoAno.toFixed(2)} €
          </span>
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border border-secondary">
            <thead className="bg-secondary text-primary">
              <tr>
                <th className="p-2 border">Categoria</th>
                <th className="p-2 border">Total do Mês</th>
                <th className="p-2 border">Acumulado Anual</th>
              </tr>
            </thead>

            <tbody>
              {categoriasFixas.map((cat) => (
                <tr key={cat} className="border-t border-gray-700">
                  <td className="p-2 capitalize">{cat}</td>

                  <td
                    className={`p-2 font-semibold ${
                      balancete[cat] >= 0 ? "text-green-400" : "text-red-400"
                    }`}
                  >
                    {balancete[cat].toFixed(2)} €
                  </td>

                  <td
                    className={`p-2 font-bold ${
                      acumuladoPorCategoria[cat] >= 0
                        ? "text-green-400"
                        : "text-red-400"
                    }`}
                  >
                    {acumuladoPorCategoria[cat].toFixed(2)} €
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-primary text-white rounded-lg shadow-md overflow-hidden overflow-x-auto">
        <table className="w-full text-sm min-w-[600px]">
          <thead className="bg-secondary text-primary">
            <tr>
              <th className="p-3 text-left">Data</th>
              <th className="p-3 text-left">Tipo</th>
              <th className="p-3 text-left">Categoria</th>
              <th className="p-3 text-left">Descrição</th>
              <th className="p-3 text-left">Obs</th>
              <th className="p-3 text-right">Valor</th>
              <th className="p-3 text-right">Ações</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan="7" className="p-4 text-center text-white">A carregar...</td>
              </tr>
            ) : movements.length === 0 ? (
              <tr>
                <td colSpan="7" className="p-4 text-center text-white">Sem movimentos registados.</td>
              </tr>
            ) : (
              movements.map((m) => (
                <tr key={m.id} className="border-t border-gray-700">
                  <td className="p-3 text-white">{m.date}</td>
                  <td className="p-3 text-white capitalize">{m.type}</td>
                  <td className="p-3 text-white capitalize">{m.category}</td>
                  <td className="p-3 text-white">{m.description || "-"}</td>
                  <td className="p-3 text-white">{m.obs || "-"}</td>
                  <td className={`p-3 text-right font-semibold ${m.type === "entrada" ? "text-green-400" : "text-red-400"}`}>
                    {m.type === "entrada" ? "+" : "-"}
                    {Number(m.value).toFixed(2)} €
                  </td>
                  <td className="p-3 text-right">
                    <button onClick={() => openEditModal(m)} className="bg-secondary text-primary px-3 py-1 rounded hover:bg-white hover:text-primary transition">
                      Editar
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg shadow-lg w-80">

            <h2 className="text-lg font-bold mb-4">
              {editingMovement ? "Editar Movimento" : type === "entrada" ? "Adicionar Entrada" : "Adicionar Saída"}
            </h2>

            <label className="block mb-2 text-sm font-medium">Data</label>
            <input type="date" className="w-full border p-2 rounded mb-4" value={date} onChange={(e) => setDate(e.target.value)} />

            <label className="block mb-2 text-sm font-medium">Categoria</label>
            <select className="w-full border p-2 rounded mb-4" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="seguros">Seguros</option>
              <option value="portagens">Portagens</option>
              <option value="combustivel">Combustível</option>
              <option value="outros">Outros</option>
              <option value="cotas">Cotas</option>
              <option value="patrocinios">Patrocínios</option>
              <option value="despesas bancarias">Despesas Bancárias</option>
              <option value="jantar">Jantar</option>
              <option value="aluguer">Aluguer</option>
              <option value="manutencao">Manutenção</option>
              <option value="estado e o.e.publicos">Estado e O.E.Publicos</option>
              <option value="equipamentos">Equipamentos</option>
                          </select>

            <label className="block mb-2 text-sm font-medium">Descrição</label>
            <input type="text" className="w-full border p-2 rounded mb-4" value={description} onChange={(e) => setDescription(e.target.value)} />

            <label className="block mb-2 text-sm font-medium">Observações</label>
            <input type="text" className="w-full border p-2 rounded mb-4" value={obs} onChange={(e) => setObs(e.target.value)} />

            <label className="block mb-2 text-sm font-medium">Valor (€)</label>
            <input type="number" className="w-full border p-2 rounded mb-4" value={value} onChange={(e) => setValue(e.target.value)} />

            <div className="flex justify-between mt-4">
  <button
    onClick={() => {
      setModalOpen(false);
      resetForm();
    }}
    className="px-4 py-2 bg-gray-300 rounded hover:bg-gray-400"
  >
    Cancelar
  </button>

  <button
    onClick={editingMovement ? updateMovement : saveMovement}
    className="px-4 py-2 bg-primary text-white rounded hover:bg-secondary"
  >
    {editingMovement ? "Guardar Alterações" : "Guardar"}
  </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
