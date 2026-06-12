"use client";

// Editor + preview styling (toolbar, .announcement-content) — self-contained CSS.
import "@/styles/components/_announcement.scss";

import { useState, useEffect } from "react";
import { Spin, Switch, Button, Input, message } from "antd";
import { ArrowLeftOutlined, SaveOutlined } from "@ant-design/icons";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  useAnnouncement,
  updateAnnouncement,
  toggleAnnouncement,
} from "@/hooks/announcement";
import { AdminGuard } from "../AdminGuard";

const TiptapEditor = dynamic(
  () => import("@/components/tiptapEditor/tiptapEditor"),
  {
    ssr: false,
    loading: () => <div style={{ minHeight: "300px", background: "#f5f5f5" }} />,
  }
);

function AnnouncementContent() {
  const { announcement, isLoading, isError, mutate } = useAnnouncement();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [isActive, setIsActive] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isToggling, setIsToggling] = useState(false);

  useEffect(() => {
    if (announcement) {
      setTitle(announcement.title || "");
      setContent(announcement.content || "");
      setIsActive(announcement.isActive || false);
    }
  }, [announcement]);

  const handleSave = async () => {
    if (!title.trim()) {
      message.error("Le titre est requis");
      return;
    }
    if (!content.trim() || content === "<p></p>") {
      message.error("Le contenu est requis");
      return;
    }
    setIsSaving(true);
    try {
      await updateAnnouncement(title, content, isActive);
      await mutate();
      message.success("Annonce mise à jour");
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : "Erreur lors de la mise à jour"
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggle = async () => {
    if (!announcement?.id) {
      message.error("Veuillez d'abord créer une annonce");
      return;
    }
    setIsToggling(true);
    try {
      const updated = await toggleAnnouncement();
      setIsActive(updated.isActive);
      await mutate();
      message.success(updated.isActive ? "Annonce activée" : "Annonce désactivée");
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : "Erreur lors de la mise à jour"
      );
    } finally {
      setIsToggling(false);
    }
  };

  if (isError) {
    return (
      <div style={{ padding: "40px", textAlign: "center" }}>
        <p style={{ color: "#ff4d4f" }}>Erreur lors du chargement</p>
        <Button onClick={() => mutate()}>Réessayer</Button>
      </div>
    );
  }

  return (
    <div style={{ padding: "24px", maxWidth: "900px", margin: "0 auto" }}>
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
          }}
        >
          <div>
            <h1 style={{ margin: 0 }}>Annonce Popup</h1>
            <p style={{ color: "#666", marginTop: "8px" }}>
              Gérez l&apos;annonce qui s&apos;affiche sur la page d&apos;accueil.
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ color: "#666" }}>
              {isActive ? "Active" : "Inactive"}
            </span>
            <Switch
              checked={isActive}
              onChange={handleToggle}
              loading={isToggling}
              disabled={!announcement?.id}
            />
          </div>
        </div>
      </div>

      {isLoading ? (
        <div style={{ textAlign: "center", padding: "40px" }}>
          <Spin size="large" />
        </div>
      ) : (
        <div>
          <div style={{ marginBottom: "20px" }}>
            <label
              style={{ display: "block", marginBottom: "8px", fontWeight: 500 }}
            >
              Titre
            </label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Célébrez les fêtes avec nous !"
              size="large"
            />
          </div>

          <div style={{ marginBottom: "20px" }}>
            <label
              style={{ display: "block", marginBottom: "8px", fontWeight: 500 }}
            >
              Contenu
            </label>
            <TiptapEditor
              value={content}
              onChange={setContent}
              placeholder="Rédigez votre annonce ici..."
            />
          </div>

          <div style={{ marginBottom: "20px" }}>
            <label
              style={{ display: "block", marginBottom: "8px", fontWeight: 500 }}
            >
              Aperçu
            </label>
            <div
              style={{
                border: "1px solid #e6ddd3",
                padding: "16px",
                background: "#faf7f3",
              }}
            >
              <div style={{ marginBottom: "12px" }}>
                <span
                  style={{
                    color: "#cf6429",
                    fontFamily: "Barlow, sans-serif",
                    fontWeight: 500,
                    fontSize: "18px",
                  }}
                >
                  {title || "Titre de l'annonce"}
                </span>
              </div>
              <div
                className="announcement-content"
                dangerouslySetInnerHTML={{
                  __html:
                    content ||
                    '<p style="color: #999">Le contenu apparaîtra ici...</p>',
                }}
              />
            </div>
          </div>

          <div style={{ marginTop: "24px" }}>
            <Button
              type="primary"
              icon={<SaveOutlined />}
              onClick={handleSave}
              loading={isSaving}
              size="large"
            >
              Enregistrer
            </Button>
          </div>

          {announcement?.updatedAt && (
            <div style={{ marginTop: "16px", fontSize: "12px", color: "#999" }}>
              Dernière mise à jour:{" "}
              {new Date(announcement.updatedAt).toLocaleDateString("fr-FR", {
                day: "numeric",
                month: "long",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function AnnouncementPage() {
  return (
    <AdminGuard>
      <AnnouncementContent />
    </AdminGuard>
  );
}
