import { Order } from "@/types/order";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Checkbox } from "@/components/ui/checkbox";
import { ChevronRight, Boxes, PackageCheck, Truck } from "lucide-react";
import { formatNumber } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

interface OrderTableProps {
  groupedOrders: Record<string, Order[]>;
  groupBy: "Cliente" | "Nr Pedido";
  selectedGroups: string[];
  onGroupSelectionChange: (groupKey: string, isSelected: boolean) => void;
  totalOrders: number;
}

const allColumns = [
  { key: "Cliente", header: "Cliente" },
  { key: "Nr Pedido", header: "Nr Pedido" },
  { key: "Data Entrega", header: "Data Entrega" },
  { key: "Produto", header: "Produto" },
  { key: "Ferramenta", header: "Ferramenta" },
  { key: "Un.At", header: "Un.At" },
  { key: "Pedido Kg", header: "Pedido Kg" },
  { key: "Pedido Pc", header: "Pedido Pc" },
  { key: "Produzido Kg", header: "Produzido Kg" },
  { key: "Embalado Kg", header: "Embalado Kg" },
  { key: "Local Entrega", header: "Local Entrega" },
  { key: "Cidade Entrega", header: "Cidade Entrega" },
  { key: "Rota", header: "Rota" },
  { key: "lat", header: "Lat/Lon" },
];

const numericColumns = new Set([
  "Pedido Kg",
  "Pedido Pc",
  "Produzido Kg",
  "Embalado Kg",
]);

const dateColumns = new Set([
  "Data Entrega",
  "Data Implant",
  "Data Ent.Orig",
  "Data Prog",
  "Data Ult Fat",
]);

export function OrderTable({
  groupedOrders,
  groupBy,
  selectedGroups,
  onGroupSelectionChange,
  totalOrders,
}: OrderTableProps) {
  if (totalOrders === 0) {
    return (
      <Card className="flex h-full items-center justify-center p-6">
        <p className="text-muted-foreground">Nenhum pedido carregado. Importe um arquivo Excel acima.</p>
      </Card>
    );
  }

  const groupKeys = Object.keys(groupedOrders);
  const columns = allColumns.filter((col) => col.key !== groupBy);

  const calculateGroupTotals = (orders: Order[]) => {
    return orders.reduce(
      (acc, order) => {
        acc.produzidoKg += Number(order["Produzido Kg"]) || 0;
        acc.embaladoKg += Number(order["Embalado Kg"]) || 0;
        return acc;
      },
      { produzidoKg: 0, embaladoKg: 0 },
    );
  };

  if (groupKeys.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <p className="text-muted-foreground">Nenhum pedido encontrado para os filtros aplicados.</p>
      </div>
    );
  }

  return (
    <ScrollArea className="h-full w-full">
      <div className="space-y-2 p-1">
        {groupKeys.map((groupKey) => {
          const ordersInGroup = groupedOrders[groupKey];
          const totals = calculateGroupTotals(ordersInGroup);
          const rota = ordersInGroup.length > 0 ? ordersInGroup[0].Rota : null;

          return (
            <Collapsible key={groupKey} className="rounded-lg border">
              <CollapsibleTrigger className="flex w-full items-center justify-between p-3 hover:bg-accent/50 transition-colors rounded-t-lg data-[state=open]:bg-accent/80">
                <div className="flex items-center gap-3">
                  <Checkbox
                    checked={selectedGroups.includes(groupKey)}
                    onCheckedChange={(checked) => onGroupSelectionChange(groupKey, !!checked)}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Selecionar ${groupKey}`}
                  />
                  <span className="font-semibold">{groupKey}</span>
                  <span className="text-sm text-muted-foreground">({ordersInGroup.length} pedidos)</span>
                </div>
                <div className="flex items-center gap-4 text-sm">
                  {rota && (
                    <div className="flex items-center gap-1.5 text-muted-foreground" title="Rota">
                      <Truck className="h-4 w-4" />
                      <span>{rota}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5 text-muted-foreground" title="Total Produzido">
                    <Boxes className="h-4 w-4" />
                    <span>{formatNumber(totals.produzidoKg)} Kg</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-muted-foreground" title="Total Embalado">
                    <PackageCheck className="h-4 w-4" />
                    <span>{formatNumber(totals.embaladoKg)} Kg</span>
                  </div>
                  <ChevronRight className="h-5 w-5 transition-transform duration-200 data-[state=open]:rotate-90" />
                </div>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="overflow-x-auto border-t">
                  <Table className="min-w-max">
                    <TableHeader>
                      <TableRow>
                        {columns.map((col) => (
                          <TableHead key={col.key} className={cn("text-xs whitespace-nowrap", numericColumns.has(col.key) && "text-right")}>
                            {col.header}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {ordersInGroup.map((order, index) => (
                        <TableRow key={index}>
                          {columns.map((col) => {
                            const value = order[col.key as keyof Order];
                            if (col.key === "lat") {
                              return (
                                <TableCell key={col.key} className="text-xs whitespace-nowrap">
                                  {order.lat && order.lon ? `${order.lat.toFixed(4)}, ${order.lon.toFixed(4)}` : "N/A"}
                                </TableCell>
                              );
                            }
                            if (dateColumns.has(col.key)) {
                              const dateValue = value as Date | string;
                              let formattedDate = "-";
                              if (dateValue) {
                                try {
                                  const date = new Date(dateValue);
                                  if (!isNaN(date.getTime())) {
                                    formattedDate = format(date, "dd/MM/yyyy");
                                  }
                                } catch (e) {
                                  // Keep default value
                                }
                              }
                              return (
                                <TableCell key={col.key} className="text-xs whitespace-nowrap">
                                  {formattedDate}
                                </TableCell>
                              );
                            }
                            if (numericColumns.has(col.key)) {
                              const options = {
                                minimumFractionDigits: col.key.endsWith(" Pc") ? 0 : 2,
                                maximumFractionDigits: col.key.endsWith(" Pc") ? 0 : 2,
                              };
                              return (
                                <TableCell key={col.key} className="text-xs whitespace-nowrap text-right">
                                  {formatNumber(value as number | string, options)}
                                </TableCell>
                              );
                            }
                            return (
                              <TableCell key={col.key} className="text-xs whitespace-nowrap">
                                {value !== undefined && value !== null ? String(value) : "-"}
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CollapsibleContent>
            </Collapsible>
          );
        })}
      </div>
    </ScrollArea>
  );
}