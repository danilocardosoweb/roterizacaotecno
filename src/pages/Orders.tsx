import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { FileText, MapPin, Loader2, Trash2, PlusCircle, Boxes, PackageCheck, PanelLeftClose } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { ExcelImporter } from "@/components/ExcelImporter";
import { OrderTable } from "@/components/OrderTable";
import { Order } from "@/types/order";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { useOrderPersistence } from "@/hooks/use-order-persistence";
import { useGeocodingCache } from "@/hooks/use-geocoding-cache";
import { searchAddress } from "@/services/nominatim";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatNumber } from "@/lib/utils";
import { format } from "date-fns";
import { AppNavigation } from "@/components/AppNavigation";
import { cn } from "@/lib/utils";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const Orders = () => {
  const { orders, setPersistedOrders, clearPersistedOrders } = useOrderPersistence();
  const { getCachedCoordinates, setCachedCoordinates } = useGeocodingCache();
  const [geocodingProgress, setGeocodingProgress] = useState(0);
  const [filters, setFilters] = useState({
    cliente: "",
    nrPedido: "",
    dataEntrega: "",
    rota: "",
  });
  const [groupBy, setGroupBy] = useState<"Cliente" | "Nr Pedido">("Cliente");
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const navigate = useNavigate();

  const geocodeMutation = useMutation({
    mutationFn: async (ordersToGeocode: Order[]) => {
      let successful = 0;
      let failed = 0;
      let fromCache = 0;
      const geocodedOrders: Order[] = [];

      for (let i = 0; i < ordersToGeocode.length; i++) {
        const order = ordersToGeocode[i];
        setGeocodingProgress(((i + 1) / ordersToGeocode.length) * 100);

        if (order.lat && order.lon) {
          geocodedOrders.push(order);
          successful++;
          continue;
        }

        // --- NOVA LÓGICA DE GEOCODIFICAÇÃO ---
        const localEntrega = order["Local Entrega"]?.trim();
        const cidadeEntregaRaw = order["Cidade Entrega"]?.trim();
        let addressQuery = "";

        // Formata "CAMPINAS - SP" para "CAMPINAS, SP"
        const cidadeEntregaFormatted = cidadeEntregaRaw ? cidadeEntregaRaw.replace(/\s*-\s*/, ", ") : "";

        if (localEntrega) {
          // Prioridade 1: Endereço completo + Cidade/Estado para máxima precisão
          addressQuery = `${localEntrega}, ${cidadeEntregaFormatted}`;
        } else if (cidadeEntregaFormatted) {
          // Prioridade 2: Apenas Cidade/Estado se o endereço não estiver disponível
          addressQuery = cidadeEntregaFormatted;
        }
        
        // Limpa a query para evitar erros
        addressQuery = addressQuery.replace(/^,\s*|\s*,$/g, '').trim();
        // --- FIM DA NOVA LÓGICA ---

        if (!addressQuery) {
          geocodedOrders.push(order);
          failed++;
          continue;
        }

        const cachedCoords = getCachedCoordinates(addressQuery);
        if (cachedCoords) {
          geocodedOrders.push({ ...order, ...cachedCoords });
          successful++;
          fromCache++;
          continue;
        }

        try {
          await delay(1100); // Mantém o delay para não sobrecarregar a API
          const results = await searchAddress(addressQuery);

          if (results && results.length > 0) {
            const coords = {
              lat: parseFloat(results[0].lat),
              lon: parseFloat(results[0].lon),
            };
            geocodedOrders.push({ ...order, ...coords });
            setCachedCoordinates(addressQuery, coords);
            successful++;
          } else {
            geocodedOrders.push(order);
            failed++;
          }
        } catch (error) {
          console.error(`Failed to geocode address: ${addressQuery}`, error);
          geocodedOrders.push(order);
          failed++;
        }
      }
      return { geocodedOrders, successful, failed, fromCache };
    },
    onSuccess: ({ geocodedOrders, successful, failed, fromCache }) => {
      setPersistedOrders(geocodedOrders);
      toast.success("Geocodificação Concluída!", {
        description: `${successful} endereços encontrados (${fromCache} do cache), ${failed} falharam.`,
      });
    },
    onError: (error) => {
      toast.error("Ocorreu um erro inesperado durante a geocodificação.", {
        description: error.message,
      });
    },
    onSettled: () => {
      setTimeout(() => setGeocodingProgress(0), 2000);
    },
  });

  const handleImport = (data: Order[]) => {
    setPersistedOrders(data);
    setSelectedGroups([]);
  };

  const handleFilterChange = (filterName: string, value: string) => {
    setFilters((prevFilters) => ({ ...prevFilters, [filterName]: value }));
  };

  const handleGroupSelectionChange = (groupKey: string, isSelected: boolean) => {
    setSelectedGroups((prev) =>
      isSelected ? [...prev, groupKey] : prev.filter((key) => key !== groupKey)
    );
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const clienteMatch = !filters.cliente || order.Cliente?.toString().toLowerCase().includes(filters.cliente.toLowerCase());
      const nrPedidoMatch = !filters.nrPedido || order["Nr Pedido"]?.toString().toLowerCase().includes(filters.nrPedido.toLowerCase());
      
      let dataEntregaMatch = true;
      if (filters.dataEntrega) {
        const dateValue = order["Data Entrega"];
        if (dateValue) {
          try {
            const date = new Date(dateValue);
            if (!isNaN(date.getTime())) {
              const formattedDate = format(date, 'dd/MM/yyyy');
              dataEntregaMatch = formattedDate.includes(filters.dataEntrega);
            } else {
              dataEntregaMatch = false;
            }
          } catch (e) {
            dataEntregaMatch = order["Data Entrega"]?.toString().toLowerCase().includes(filters.dataEntrega.toLowerCase());
          }
        } else {
          dataEntregaMatch = false;
        }
      }

      const rotaMatch = !filters.rota || order.Rota?.toString().toLowerCase().includes(filters.rota.toLowerCase());
      return clienteMatch && nrPedidoMatch && dataEntregaMatch && rotaMatch;
    });
  }, [orders, filters]);

  const groupedOrders = useMemo(() => {
    return filteredOrders.reduce((acc, order) => {
      const key = order[groupBy]?.toString();
      if (key) {
        if (!acc[key]) {
          acc[key] = [];
        }
        acc[key].push(order);
      }
      return acc;
    }, {} as Record<string, Order[]>);
  }, [filteredOrders, groupBy]);

  const selectedTotals = useMemo(() => {
    return selectedGroups.reduce(
      (acc, groupKey) => {
        const ordersInGroup = groupedOrders[groupKey] || [];
        ordersInGroup.forEach((order) => {
          acc.produzidoKg += Number(order["Produzido Kg"]) || 0;
          acc.embaladoKg += Number(order["Embalado Kg"]) || 0;
        });
        return acc;
      },
      { produzidoKg: 0, embaladoKg: 0 },
    );
  }, [selectedGroups, groupedOrders]);

  const handleAddToRoute = () => {
    const selectedOrders = selectedGroups.flatMap((groupKey) => groupedOrders[groupKey] || []);

    const geocodedOrders = selectedOrders.filter((order) => order.lat && order.lon);

    if (geocodedOrders.length === 0) {
      toast.error("Nenhum pedido selecionado possui coordenadas.", {
        description: "Por favor, geocodifique os pedidos antes de adicioná-los à rota.",
      });
      return;
    }

    const waypointsByCoord = new Map<string, { lat: number; lon: number; address: string; orders: Order[] }>();

    geocodedOrders.forEach((order) => {
      const key = `${order.lat!.toFixed(6)},${order.lon!.toFixed(6)}`;
      const address = order["Local Entrega"] || order.Cliente || "Endereço desconhecido";

      if (waypointsByCoord.has(key)) {
        waypointsByCoord.get(key)!.orders.push(order);
      } else {
        waypointsByCoord.set(key, {
          lat: order.lat!,
          lon: order.lon!,
          address: address,
          orders: [order],
        });
      }
    });

    const waypointsForRoute = Array.from(waypointsByCoord.values());

    toast.success(`${waypointsForRoute.length} pontos de entrega adicionados à rota!`);
    navigate("/", { state: { newWaypoints: waypointsForRoute } });
  };

  return (
    <div className="flex h-full w-full">
      <aside className={cn(
        "border-r bg-card shadow-lg flex flex-col transition-all duration-300 ease-in-out",
        isSidebarOpen ? "w-72" : "w-[80px]"
      )}>
        <div className="flex h-16 items-center justify-between border-b px-4">
          {isSidebarOpen && (
            <div className="flex items-center gap-2">
              <div>
                <h1 className="text-xl font-bold truncate">Roterização</h1>
                <p className="text-xs text-muted-foreground truncate">TecnoPerfil</p>
              </div>
            </div>
          )}
          <Button 
            variant="ghost" 
            size="icon" 
            className={cn("transition-all", !isSidebarOpen && "mx-auto rotate-180")}
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            aria-label={isSidebarOpen ? "Recolher menu" : "Expandir menu"}
          >
            <PanelLeftClose className="h-5 w-5" />
          </Button>
        </div>
        <AppNavigation isCollapsed={!isSidebarOpen} />
      </aside>
      <main className="flex-1 flex h-full flex-col space-y-4 p-4 overflow-y-auto relative">
        <header className="flex items-center justify-between">
          <h1 className="flex items-center gap-3 text-2xl font-bold">
            <FileText className="h-6 w-6 text-primary" />
            Carteira de Pedidos
          </h1>
          <div className="flex items-center gap-2">
            <ExcelImporter onImport={handleImport} />
            <Button onClick={() => geocodeMutation.mutate(orders)} disabled={orders.length === 0 || geocodeMutation.isPending} className="gap-2">
              {geocodeMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
              Geocodificar
            </Button>
            <Button variant="destructive" onClick={() => { clearPersistedOrders(); toast.info("Dados limpos."); }} disabled={orders.length === 0} className="gap-2">
              <Trash2 className="h-4 w-4" />
              Limpar
            </Button>
          </div>
        </header>

        {geocodeMutation.isPending && (
          <div className="space-y-2">
            <Progress value={geocodingProgress} />
            <p className="text-center text-sm text-muted-foreground">
              Processando {Math.round((geocodingProgress / 100) * orders.length)} de {orders.length} pedidos...
            </p>
          </div>
        )}

        <div className="border rounded-lg p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <Input placeholder="Filtrar por Cliente..." value={filters.cliente} onChange={(e) => handleFilterChange("cliente", e.target.value)} />
            <Input placeholder="Filtrar por Nr Pedido..." value={filters.nrPedido} onChange={(e) => handleFilterChange("nrPedido", e.target.value)} />
            <Input placeholder="Filtrar por Data Entrega..." value={filters.dataEntrega} onChange={(e) => handleFilterChange("dataEntrega", e.target.value)} />
            <Input placeholder="Filtrar por Rota..." value={filters.rota} onChange={(e) => handleFilterChange("rota", e.target.value)} />
            <Select value={groupBy} onValueChange={(value: "Cliente" | "Nr Pedido") => setGroupBy(value)}>
              <SelectTrigger>
                <SelectValue placeholder="Agrupar por..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Cliente">Agrupar por Cliente</SelectItem>
                <SelectItem value="Nr Pedido">Agrupar por Nr Pedido</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {selectedGroups.length > 0 && (
            <div className="flex items-center justify-between border-t pt-4">
              <div>
                <p className="text-sm font-medium">{selectedGroups.length} grupos selecionados.</p>
                <div className="mt-1 flex items-center gap-4 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <Boxes className="h-3.5 w-3.5" />
                    <span>
                      Total Produzido: <strong>{formatNumber(selectedTotals.produzidoKg)} Kg</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <PackageCheck className="h-3.5 w-3.5" />
                    <span>
                      Total Embalado: <strong>{formatNumber(selectedTotals.embaladoKg)} Kg</strong>
                    </span>
                  </div>
                </div>
              </div>
              <Button onClick={handleAddToRoute} className="gap-2">
                <PlusCircle className="h-4 w-4" />
                Adicionar à Rota
              </Button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-hidden rounded-lg border">
          <OrderTable
            groupedOrders={groupedOrders}
            groupBy={groupBy}
            selectedGroups={selectedGroups}
            onGroupSelectionChange={handleGroupSelectionChange}
            totalOrders={orders.length}
          />
        </div>
      </main>
    </div>
  );
};

export default Orders;