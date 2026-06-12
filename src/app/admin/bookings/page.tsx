"use client";

import { useMemo, useState } from "react";
import { Spin, Button, Table, message, Select, DatePicker } from "antd";
import { ArrowLeftOutlined, DownloadOutlined } from "@ant-design/icons";
import Link from "next/link";
import dayjs, { type Dayjs } from "dayjs";
import {
  useBookings,
  exportBookingEmailsCsv,
} from "@/hooks/booking/bookingAdmin";
import { Booking, CATEGORY_LABELS } from "@/types/booking";
import { AdminGuard } from "../AdminGuard";

const PAGE_SIZE = 50;
type Category = Booking["category"];

function BookingsContent() {
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<Category | null>(null);
  const [dateFilter, setDateFilter] = useState<Dayjs | null>(null);
  const { data, isLoading, isError, mutate } = useBookings(page, PAGE_SIZE);

  const filteredBookings = useMemo(() => {
    let bookings = data?.bookings || [];
    if (categoryFilter)
      bookings = bookings.filter((b) => b.category === categoryFilter);
    if (dateFilter)
      bookings = bookings.filter((b) => {
        if (!b.arrivalDate) return false;
        return dayjs(b.arrivalDate).isSame(dateFilter, "day");
      });
    return bookings;
  }, [data?.bookings, categoryFilter, dateFilter]);

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportBookingEmailsCsv();
      message.success("Export CSV téléchargé");
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : "Erreur lors de l'export"
      );
    } finally {
      setExporting(false);
    }
  };

  const copyCell = {
    onCell: () => ({
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        const text = (e.currentTarget as HTMLElement).innerText?.trim();
        if (text && text !== "—") {
          navigator.clipboard.writeText(text);
          message.success("Copié");
        }
      },
      style: { cursor: "pointer" },
    }),
  };

  const columns = [
    {
      title: "Date d'arrivée",
      dataIndex: "arrivalDate",
      key: "arrivalDate",
      ...copyCell,
      render: (date: string | undefined) =>
        date
          ? new Date(date).toLocaleDateString("fr-FR", {
              day: "numeric",
              month: "long",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "—",
    },
    {
      title: "Nom",
      key: "name",
      ...copyCell,
      render: (_: unknown, record: Booking) =>
        `${record.firstName} ${record.lastName}`,
    },
    { title: "Email", dataIndex: "email", key: "email", ...copyCell },
    { title: "Téléphone", dataIndex: "phone", key: "phone", ...copyCell },
    {
      title: "Couverts",
      dataIndex: "seats",
      key: "seats",
      align: "center" as const,
      ...copyCell,
      render: (seats: number | undefined) => seats ?? "—",
    },
    {
      title: "Catégorie",
      dataIndex: "category",
      key: "category",
      ...copyCell,
      render: (category: Category) => CATEGORY_LABELS[category] || category,
    },
    {
      title: "Commentaire",
      dataIndex: "comment",
      key: "comment",
      ellipsis: true,
      ...copyCell,
      render: (comment: string | undefined) => comment || "—",
    },
    {
      title: "Créée le",
      dataIndex: "createdAt",
      key: "createdAt",
      ...copyCell,
      render: (date: string) =>
        new Date(date).toLocaleDateString("fr-FR", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
    },
  ];

  if (isError) {
    return (
      <div style={{ padding: "40px", textAlign: "center" }}>
        <p style={{ color: "#ff4d4f" }}>
          Erreur lors du chargement des réservations
        </p>
        <Button onClick={() => mutate()}>Réessayer</Button>
      </div>
    );
  }

  return (
    <div style={{ padding: "24px", maxWidth: "1200px", margin: "0 auto" }}>
      <div style={{ marginBottom: "24px" }}>
        <Link
          href="/admin"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            color: "#666",
            textDecoration: "none",
            marginBottom: "16px",
          }}
        >
          <ArrowLeftOutlined />
          Retour au tableau de bord
        </Link>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "16px",
          }}
        >
          <div>
            <h1 style={{ margin: 0 }}>Réservations</h1>
            <p style={{ color: "#666", marginTop: "8px" }}>
              Consultez les réservations et exportez les emails en CSV.
            </p>
          </div>
          <Button
            type="primary"
            icon={<DownloadOutlined />}
            onClick={handleExport}
            loading={exporting}
          >
            Export CSV
          </Button>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          gap: "12px",
          marginBottom: "16px",
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <Select
          placeholder="Catégorie"
          allowClear
          style={{ minWidth: 160 }}
          value={categoryFilter}
          onChange={(value) => setCategoryFilter(value ?? null)}
          options={Object.entries(CATEGORY_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
        />
        <DatePicker
          format="DD/MM/YYYY"
          placeholder="Date d'arrivée"
          value={dateFilter}
          onChange={(date) => setDateFilter(date)}
          allowClear
        />
      </div>

      {isLoading ? (
        <div style={{ textAlign: "center", padding: "40px" }}>
          <Spin size="large" />
        </div>
      ) : (
        <Table
          dataSource={filteredBookings}
          columns={columns}
          rowKey="id"
          pagination={{
            current: page,
            pageSize: PAGE_SIZE,
            total: data?.count || 0,
            onChange: (p) => setPage(p),
            showTotal: (total) =>
              `${total} réservation${total > 1 ? "s" : ""}`,
          }}
          scroll={{ x: 900 }}
        />
      )}
    </div>
  );
}

export default function BookingsPage() {
  return (
    <AdminGuard>
      <BookingsContent />
    </AdminGuard>
  );
}
