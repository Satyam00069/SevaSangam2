import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Package, Plus, Warehouse as WarehouseIcon } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { useRealtimeSync } from '../../hooks/useRealtimeSync';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { ApiError } from '../../services/apiClient';
import {
  phase6And7Service,
  type ResourceCategory,
  type ResourceItem,
} from '../../services/phase6And7Service';
import { NGO_NAV } from './NgoDashboardPage';

const RESOURCE_CATS: Array<{ value: ResourceCategory; label: string }> = [
  { value: 'FOOD', label: 'Food' },
  { value: 'WATER', label: 'Water' },
  { value: 'MEDICINES', label: 'Medicines' },
  { value: 'MEDICAL_EQUIPMENT', label: 'Medical Equipment' },
  { value: 'BLANKETS', label: 'Blankets' },
  { value: 'CLOTHING', label: 'Clothing' },
  { value: 'HYGIENE_KITS', label: 'Hygiene Kits' },
  { value: 'RESCUE_EQUIPMENT', label: 'Rescue Equipment' },
  { value: 'VEHICLES', label: 'Vehicles' },
  { value: 'SHELTER_SUPPLIES', label: 'Shelter Supplies' },
];

export function NgoInventoryPage() {
  const queryClient = useQueryClient();
  useRealtimeSync([['ngo', 'inventory']]);

  const [whOpen, setWhOpen] = useState(false);
  const [whName, setWhName] = useState('');
  const [whAddress, setWhAddress] = useState('');

  const [resOpen, setResOpen] = useState(false);
  const [warehouseId, setWarehouseId] = useState('');
  const [category, setCategory] = useState<ResourceCategory>('FOOD');
  const [itemName, setItemName] = useState('');
  const [unit, setUnit] = useState('packets');
  const [initialQuantity, setInitialQuantity] = useState(100);
  const [reorderThreshold, setReorderThreshold] = useState(20);

  const [txTarget, setTxTarget] = useState<ResourceItem | null>(null);
  const [txType, setTxType] = useState<'ADD' | 'RESERVE' | 'RELEASE' | 'DISPATCH' | 'DELIVER'>('RESERVE');
  const [txQuantity, setTxQuantity] = useState(10);
  const [txNotes, setTxNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const invQuery = useQuery({
    queryKey: ['ngo', 'inventory'],
    queryFn: () => phase6And7Service.getInventory(),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['ngo', 'inventory'] });
  };

  const createWhMutation = useMutation({
    mutationFn: () => phase6And7Service.createWarehouse({ name: whName, address: whAddress }),
    onSuccess: () => {
      setWhOpen(false);
      setWhName('');
      setWhAddress('');
      setErrorMsg(null);
      invalidate();
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Failed to add warehouse'),
  });

  const createResMutation = useMutation({
    mutationFn: () =>
      phase6And7Service.addResource({
        warehouseId,
        category,
        itemName,
        unit,
        initialQuantity,
        reorderThreshold,
      }),
    onSuccess: () => {
      setResOpen(false);
      setItemName('');
      setErrorMsg(null);
      invalidate();
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Failed to add resource'),
  });

  const txMutation = useMutation({
    mutationFn: () =>
      phase6And7Service.mutateStock(txTarget!.id, {
        transactionType: txType,
        quantity: txQuantity,
        notes: txNotes || undefined,
      }),
    onSuccess: () => {
      setTxTarget(null);
      setTxNotes('');
      setErrorMsg(null);
      invalidate();
    },
    onError: (err) =>
      setErrorMsg(err instanceof ApiError ? err.message : 'Atomic stock update failed'),
  });

  const data = invQuery.data;

  return (
    <DashboardLayout navItems={NGO_NAV} sectionTitle="NGO Operations">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold text-slate-900">
              Warehouses & Atomic Inventory
            </h1>
            <p className="text-sm text-slate-600">
              Manage multiple NGO warehouses with atomic stock reservations, dispatches,
              and shortage alerts.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setWhOpen(true)}>
              <WarehouseIcon className="h-4 w-4" />
              Add Warehouse
            </Button>
            <Button
              onClick={() => {
                setWarehouseId(data?.warehouses[0]?.id ?? '');
                setResOpen(true);
              }}
              disabled={(data?.warehouses.length ?? 0) === 0}
            >
              <Plus className="h-4 w-4" />
              Add Resource Stock
            </Button>
          </div>
        </div>

        {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

        {(data?.shortages.length ?? 0) > 0 && (
          <Alert variant="warning" title="Resource Shortage Alerts">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {data!.shortages.map((s) => `${s.itemName} (${s.availableQuantity} ${s.unit})`).join(', ')}
              </span>
            </div>
          </Alert>
        )}

        {/* Warehouses */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data?.warehouses.map((wh) => (
            <Card key={wh.id}>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <WarehouseIcon className="h-4 w-4 text-[#0F766E]" />
                  <span>{wh.name}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{wh.address}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Resource Stock Table */}
        <Card>
          <CardHeader className="flex items-center gap-2">
            <Package className="h-4 w-4 text-[#0F766E]" />
            <h2 className="font-heading text-base font-bold text-slate-900">
              Inventory Ledger ({data?.resources.length ?? 0})
            </h2>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Item</th>
                  <th className="px-5 py-3">Warehouse</th>
                  <th className="px-5 py-3">Available</th>
                  <th className="px-5 py-3">Reserved</th>
                  <th className="px-5 py-3">Dispatched</th>
                  <th className="px-5 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.resources.length ?? 0) === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-6 text-center text-slate-500">
                      Add a warehouse and resource stock to begin tracking inventory.
                    </td>
                  </tr>
                )}
                {data?.resources.map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-slate-900">{r.itemName}</p>
                      <span className="text-xs text-slate-500">{r.category}</span>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600">
                      {r.warehouseName ?? 'Warehouse'}
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={r.isShortage ? 'danger' : 'success'}>
                        {r.availableQuantity} {r.unit}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-slate-700">{r.reservedQuantity}</td>
                    <td className="px-5 py-3 text-slate-700">{r.dispatchedQuantity}</td>
                    <td className="px-5 py-3">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setErrorMsg(null);
                          setTxTarget(r);
                        }}
                      >
                        Stock Action
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      {/* Add Warehouse Modal */}
      <Modal open={whOpen} onClose={() => setWhOpen(false)} title="Add NGO Warehouse">
        <div className="space-y-4">
          <Input label="Warehouse Name" value={whName} onChange={(e) => setWhName(e.target.value)} />
          <Input label="Address" value={whAddress} onChange={(e) => setWhAddress(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setWhOpen(false)}>Cancel</Button>
            <Button
              loading={createWhMutation.isPending}
              disabled={whName.trim().length < 2 || whAddress.trim().length < 5}
              onClick={() => createWhMutation.mutate()}
            >
              Create Warehouse
            </Button>
          </div>
        </div>
      </Modal>

      {/* Add Resource Modal */}
      <Modal open={resOpen} onClose={() => setResOpen(false)} title="Add Resource Item">
        <div className="space-y-4">
          <Select
            label="Warehouse"
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
            options={(data?.warehouses ?? []).map((w) => ({ value: w.id, label: w.name }))}
          />
          <Select
            label="Resource Category"
            value={category}
            onChange={(e) => setCategory(e.target.value as ResourceCategory)}
            options={RESOURCE_CATS}
          />
          <Input label="Item Name" value={itemName} onChange={(e) => setItemName(e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="Unit" value={unit} onChange={(e) => setUnit(e.target.value)} />
            <Input
              label="Initial Qty"
              type="number"
              min={0}
              value={initialQuantity}
              onChange={(e) => setInitialQuantity(Number(e.target.value) || 0)}
            />
            <Input
              label="Reorder Alert"
              type="number"
              min={0}
              value={reorderThreshold}
              onChange={(e) => setReorderThreshold(Number(e.target.value) || 0)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResOpen(false)}>Cancel</Button>
            <Button
              loading={createResMutation.isPending}
              disabled={!warehouseId || itemName.trim().length < 2}
              onClick={() => createResMutation.mutate()}
            >
              Save Resource
            </Button>
          </div>
        </div>
      </Modal>

      {/* Atomic Stock Transaction Modal */}
      <Modal
        open={Boolean(txTarget)}
        onClose={() => setTxTarget(null)}
        title={`Atomic Stock Transaction: ${txTarget?.itemName ?? ''}`}
      >
        <div className="space-y-4">
          <Select
            label="Transaction Type"
            value={txType}
            onChange={(e) => setTxType(e.target.value as typeof txType)}
            options={[
              { value: 'RESERVE', label: 'RESERVE — Lock stock for request' },
              { value: 'DISPATCH', label: 'DISPATCH — Send out from warehouse' },
              { value: 'DELIVER', label: 'DELIVER — Confirm delivery' },
              { value: 'RELEASE', label: 'RELEASE — Return reserved to available' },
              { value: 'ADD', label: 'ADD — Restock warehouse' },
            ]}
          />
          <Input
            label="Quantity"
            type="number"
            min={1}
            value={txQuantity}
            onChange={(e) => setTxQuantity(Math.max(1, Number(e.target.value) || 1))}
          />
          <Input
            label="Notes"
            value={txNotes}
            onChange={(e) => setTxNotes(e.target.value)}
            placeholder="Dispatch reference or destination"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTxTarget(null)}>Cancel</Button>
            <Button loading={txMutation.isPending} onClick={() => txMutation.mutate()}>
              Execute Atomic Transaction
            </Button>
          </div>
        </div>
      </Modal>
    </DashboardLayout>
  );
}
