import {
  createContext,
  useContext,
  useRef,
  useState,
  type ComponentProps,
  type ComponentRef,
} from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Body } from "./quiet-ui";
import { StudyAction } from "./StudyControls";
import { ActionMenuPanel } from "./ActionOptions";
import { TextAction } from "./CommunityControls";
import { useInterfaceCopy } from "../lib/use-interface-copy";

type MenuActions = {
  id: string;
  label: string;
  publicLabel: string;
  publicNotice: string;
  draftLabel: string;
  unshareLabel: string;
  onPublic: () => void;
  onUnshare?: () => void;
};

type Menu = MenuActions & {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
};

const MenuContext = createContext<{
  activeId: string | undefined;
  open: (anchor: ComponentRef<typeof Pressable>, actions: MenuActions) => void;
  close: () => void;
}>({ activeId: undefined, open: () => {}, close: () => {} });

export function useSharedNoteMenu() {
  return useContext(MenuContext);
}

// Put the popup above the reading sheet's scroll view so cards cannot clip it.
export function SharedNoteMenuHost({
  children,
  style,
  compactActions = false,
}: Pick<ComponentProps<typeof View>, "children" | "style"> & { compactActions?: boolean }) {
  const host = useRef<ComponentRef<typeof View>>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [confirm, setConfirm] = useState<"public" | "unshare" | null>(null);
  const tr = useInterfaceCopy();
  const close = () => setMenu(null);

  function open(anchor: ComponentRef<typeof Pressable>, actions: MenuActions) {
    anchor.measureInWindow((x, y, width, height) => {
      host.current?.measureInWindow((hostX, hostY, hostWidth, hostHeight) => {
        if (!hostWidth || !hostHeight || !width || !height) return;
        const menuWidth = Math.min(280, hostWidth - 24);
        const anchorTop = y - hostY;
        const anchorBottom = anchorTop + height;
        const roomAbove = anchorTop - 16;
        const roomBelow = hostHeight - anchorBottom - 16;
        const below = roomBelow >= 220 || roomBelow >= roomAbove;
        setConfirm(null);
        setMenu({
          ...actions,
          left: Math.min(
            Math.max(12, x + width - hostX - menuWidth),
            hostWidth - menuWidth - 12,
          ),
          width: menuWidth,
          top: below ? anchorBottom + 4 : undefined,
          bottom: below ? undefined : hostHeight - anchorTop + 4,
          maxHeight: below ? roomBelow : roomAbove,
        });
      });
    });
  }

  return (
    <MenuContext.Provider value={{ activeId: menu?.id, open, close }}>
      <View ref={host} collapsable={false} style={style}>
        {children}
        {menu && (
          <View
            style={[StyleSheet.absoluteFill, styles.overlay]}
            pointerEvents="box-none"
          >
            <Pressable
              accessible={false}
              importantForAccessibility="no"
              onPress={close}
              style={StyleSheet.absoluteFill}
            />
            <ActionMenuPanel
              label={menu.label}
              onClose={close}
              style={{
                left: menu.left,
                width: menu.width,
                top: menu.top,
                bottom: menu.bottom,
                maxHeight: menu.maxHeight,
              }}
            >
              {confirm === "public" ? (
                <>
                  <Body small>{menu.publicNotice}</Body>
                  <StudyAction
                    title={menu.draftLabel}
                    onPress={() => {
                      close();
                      menu.onPublic();
                    }}
                  />
                </>
              ) : confirm === "unshare" ? (
                <>
                  <Body small>{tr("Confirm removal")}</Body>
                  <TextAction
                    destructive
                    icon="eye-off-outline"
                    title={menu.unshareLabel}
                    onPress={() => {
                      close();
                      menu.onUnshare?.();
                    }}
                  />
                  <TextAction title={tr("Cancel")} onPress={() => setConfirm(null)} />
                </>
              ) : (
                <>
                  <NoteMenuAction compact={compactActions} icon="chatbubbles-outline"
                    title={menu.publicLabel} onPress={() => setConfirm("public")} />
                  {menu.onUnshare && (
                    <NoteMenuAction compact={compactActions} destructive icon="eye-off-outline"
                      title={menu.unshareLabel}
                      onPress={() => {
                        if (compactActions) {
                          setConfirm("unshare");
                        } else {
                          close();
                          menu.onUnshare?.();
                        }
                      }}
                    />
                  )}
                </>
              )}
            </ActionMenuPanel>
          </View>
        )}
      </View>
    </MenuContext.Provider>
  );
}

function NoteMenuAction({ compact, destructive, ...props }: {
  compact: boolean;
  destructive?: boolean;
} & Pick<ComponentProps<typeof TextAction>, "title" | "icon" | "onPress">) {
  return compact ? <TextAction destructive={destructive} {...props} /> : <StudyAction secondary {...props} />;
}

const styles = StyleSheet.create({
  overlay: { zIndex: 2 },
});
