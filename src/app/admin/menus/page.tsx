"use client";

import { useState, useRef } from "react";
import { Spin, Switch, Button, message, Modal } from "antd";
import {
  UploadOutlined,
  FileOutlined,
  DeleteOutlined,
  EyeOutlined,
  ArrowLeftOutlined,
} from "@ant-design/icons";
import Link from "next/link";
import {
  useMenus,
  uploadMenuPdf,
  toggleMenuActive,
  deleteMenu,
} from "@/hooks/menu";
import { Menu, MENU_TYPE_LABELS, MenuType } from "@/types/menu";
import { AdminGuard } from "../AdminGuard";

interface MenuCardProps {
  menu: Menu;
  onToggle: () => void;
  onUpload: (file: File) => void;
  onDelete: () => void;
  isLoading: boolean;
}

const MenuCard = ({
  menu,
  onToggle,
  onUpload,
  onDelete,
  isLoading,
}: MenuCardProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.type !== "application/pdf") {
        message.error("Seuls les fichiers PDF sont acceptés");
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        message.error("Le fichier ne doit pas dépasser 10 Mo");
        return;
      }
      onUpload(file);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div
      style={{
        border: "1px solid #e6ddd3",
        padding: "20px",
        marginBottom: "16px",
        backgroundColor: menu.pdfUrl ? "#fff" : "#faf7f3",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "16px",
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: "18px" }}>
            {MENU_TYPE_LABELS[menu.type]}
          </h3>
          <span style={{ color: "#666", fontSize: "12px" }}>{menu.type}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ color: "#666", fontSize: "14px" }}>
            {menu.isActive ? "Actif" : "Inactif"}
          </span>
          <Switch
            checked={menu.isActive}
            onChange={onToggle}
            disabled={!menu.pdfUrl || isLoading}
            loading={isLoading}
          />
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        {menu.pdfUrl ? (
          <>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                color: "#52c41a",
                flex: 1,
              }}
            >
              <FileOutlined />
              <span>PDF téléchargé</span>
            </div>
            <Button
              icon={<EyeOutlined />}
              href={menu.pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Voir
            </Button>
            <Button
              icon={<UploadOutlined />}
              onClick={() => fileInputRef.current?.click()}
              loading={isLoading}
            >
              Remplacer
            </Button>
            <Button
              icon={<DeleteOutlined />}
              danger
              onClick={onDelete}
              loading={isLoading}
            >
              Supprimer
            </Button>
          </>
        ) : (
          <Button
            type="primary"
            icon={<UploadOutlined />}
            onClick={() => fileInputRef.current?.click()}
            loading={isLoading}
          >
            Télécharger un PDF
          </Button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf"
        onChange={handleFileChange}
        style={{ display: "none" }}
      />

      {menu.updatedAt && (
        <div style={{ marginTop: "12px", fontSize: "12px", color: "#999" }}>
          Dernière mise à jour:{" "}
          {new Date(menu.updatedAt).toLocaleDateString("fr-FR", {
            day: "numeric",
            month: "long",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </div>
      )}
    </div>
  );
};

function MenusContent() {
  const { menus, isLoading, isError, mutate } = useMenus();
  const [loadingType, setLoadingType] = useState<MenuType | null>(null);

  const handleToggle = async (type: MenuType) => {
    setLoadingType(type);
    try {
      await toggleMenuActive(type);
      await mutate();
      message.success("Statut du menu mis à jour");
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : "Erreur lors de la mise à jour"
      );
    } finally {
      setLoadingType(null);
    }
  };

  const handleUpload = async (type: MenuType, file: File) => {
    setLoadingType(type);
    try {
      const currentMenu = menus.find((m) => m.type === type);
      await uploadMenuPdf(type, file, currentMenu?.isActive || false);
      await mutate();
      message.success("PDF téléchargé avec succès");
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : "Erreur lors du téléchargement"
      );
    } finally {
      setLoadingType(null);
    }
  };

  const handleDelete = (type: MenuType) => {
    Modal.confirm({
      title: "Supprimer le menu",
      content: `Êtes-vous sûr de vouloir supprimer le menu "${MENU_TYPE_LABELS[type]}" ? Cette action est irréversible.`,
      okText: "Supprimer",
      okType: "danger",
      cancelText: "Annuler",
      onOk: async () => {
        setLoadingType(type);
        try {
          await deleteMenu(type);
          await mutate();
          message.success("Menu supprimé");
        } catch (error) {
          message.error(
            error instanceof Error
              ? error.message
              : "Erreur lors de la suppression"
          );
        } finally {
          setLoadingType(null);
        }
      },
    });
  };

  if (isError) {
    return (
      <div style={{ padding: "40px", textAlign: "center" }}>
        <p style={{ color: "#ff4d4f" }}>Erreur lors du chargement des menus</p>
        <Button onClick={() => mutate()}>Réessayer</Button>
      </div>
    );
  }

  return (
    <div style={{ padding: "24px", maxWidth: "800px", margin: "0 auto" }}>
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
        <h1 style={{ margin: 0 }}>Gestion des Menus</h1>
        <p style={{ color: "#666", marginTop: "8px" }}>
          Gérez les menus PDF de votre restaurant. Activez ou désactivez les
          menus selon la saison.
        </p>
      </div>

      {isLoading ? (
        <div style={{ textAlign: "center", padding: "40px" }}>
          <Spin size="large" />
        </div>
      ) : (
        <div>
          {menus.map((menu) => (
            <MenuCard
              key={menu.type}
              menu={menu}
              onToggle={() => handleToggle(menu.type)}
              onUpload={(file) => handleUpload(menu.type, file)}
              onDelete={() => handleDelete(menu.type)}
              isLoading={loadingType === menu.type}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function MenusPage() {
  return (
    <AdminGuard>
      <MenusContent />
    </AdminGuard>
  );
}
