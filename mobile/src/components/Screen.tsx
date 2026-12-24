import { Image } from "expo-image";
import { useContext, useState, type ReactElement, type ReactNode } from "react";
import { FlatList, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import desert from "@assets/desert.webp";
import { SelectedAccount, queryClient, syncNow } from "@/lib/api";
import { toast } from "@/lib/overlay";
import { colors } from "@/lib/theme";
import { Announcements } from "./Announcements";
import { MainHeader, SubHeader } from "./Header";

export const Background = () => (
  <Image source={desert} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="center" />
);

interface Props {
  title: string;
  /** One of the five main screens, with the account ribbon instead of a back button. */
  main?: boolean;
  logo?: boolean;
  note?: string | null;
  right?: ReactNode;
  /** False on a screen that has nowhere to go back to. */
  back?: boolean;
  /** Pulling down syncs the account, or does this instead. */
  refresh?: () => Promise<unknown>;
}

function useRefresh(refresh?: () => Promise<unknown>) {
  const account = useContext(SelectedAccount)?.account;
  const [busy, setBusy] = useState(false);
  const pull = async () => {
    setBusy(true);
    try {
      if (refresh) await refresh();
      else {
        if (account) await syncNow(account.id);
        await queryClient.invalidateQueries({ type: "active" });
      }
    } catch (err) {
      toast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return <RefreshControl refreshing={busy} onRefresh={() => void pull()} tintColor={colors.red} />;
}

const Frame = ({ title, main, logo, note, right, back, children }: Props & { children: ReactNode }) => (
  <View style={{ flex: 1, backgroundColor: colors.paper }}>
    <Background />
    {main ? (
      <MainHeader title={title} logo={logo} />
    ) : (
      <SubHeader title={title} note={note} right={right} back={back} />
    )}
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {children}
    </KeyboardAvoidingView>
  </View>
);

const usePadding = (main?: boolean) => {
  const { bottom } = useSafeAreaInsets();
  return [styles.content, { paddingTop: main ? 12 : 8, paddingBottom: Math.max(bottom, 12) + 18 }];
};

export function Screen({ children, ...props }: Props & { children: ReactNode }) {
  const refresh = useRefresh(props.refresh);
  return (
    <Frame {...props}>
      <ScrollView
        refreshControl={refresh}
        contentContainerStyle={usePadding(props.main)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {props.main && <Announcements />}
        {children}
      </ScrollView>
    </Frame>
  );
}

/** For long lists, which only draw what's near the screen. */
export function ListScreen<T>({
  data,
  render,
  keyOf,
  header,
  footer,
  empty,
  ...props
}: Props & {
  data: T[];
  render(item: T, index: number): ReactElement;
  keyOf(item: T, index: number): string;
  header?: ReactElement;
  footer?: ReactElement;
  empty?: ReactElement;
}) {
  const refresh = useRefresh(props.refresh);
  return (
    <Frame {...props}>
      <FlatList
        data={data}
        renderItem={({ item, index }) => render(item, index)}
        keyExtractor={keyOf}
        ListHeaderComponent={header && <View style={{ gap: 18 }}>{header}</View>}
        ListFooterComponent={footer}
        ListEmptyComponent={empty}
        refreshControl={refresh}
        contentContainerStyle={usePadding(props.main)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={7}
      />
    </Frame>
  );
}

/** For the map, which fills everything below the header itself. */
export const FullScreen = ({ children, ...props }: Props & { children: ReactNode }) => (
  <Frame {...props}>{children}</Frame>
);

const styles = StyleSheet.create({
  content: { paddingHorizontal: 14, gap: 18 },
});
