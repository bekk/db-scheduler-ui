/*
 * Copyright (C) Bekk
 *
 * <p>Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file
 * except in compliance with the License. You may obtain a copy of the License at
 *
 * <p>http://www.apache.org/licenses/LICENSE-2.0
 *
 * <p>Unless required by applicable law or agreed to in writing, software distributed under the
 * License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either
 * express or implied. See the License for the specific language governing permissions and
 * limitations under the License.
 */
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  Button,
  Flex,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Progress,
  Text,
  useToast,
} from '@chakra-ui/react';
import { ChevronDownIcon } from '@chakra-ui/icons';
import { useEffect, useRef, useState } from 'react';
import { rerunFailed } from 'src/services/rerunFailed';
import { runAll } from 'src/services/runAll';
import { StillRunningError } from 'src/services/StillRunningError';
import { getReadonly } from 'src/utils/config';

interface GroupAction {
  menuText: string;
  /** Shown greyed out with this text when there is nothing to act on. */
  emptyText: string;
  count: number;
  title: string;
  body: string;
  confirm: string;
  /** Shown next to the progress bar while it runs. */
  busyText: string;
  color: 'red' | 'blue';
  call: () => Promise<{ rescheduled: number }>;
}

/**
 * Actions on all of a task's instances, not only the loaded ones, each behind a confirmation.
 * A menu so more can join it (e.g. delete all).
 */
export const GroupActions: React.FC<{
  taskName: string;
  failing: number;
  /** Instances not running now: what "run all" would move. */
  runnable: number;
  onDone: () => void;
}> = ({ taskName, failing, runnable, onDone }) => {
  const [confirming, setConfirming] = useState<GroupAction | null>(null);
  const [busy, setBusy] = useState<GroupAction | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const toast = useToast();

  if (getReadonly()) {
    return null;
  }

  const actions: GroupAction[] = [
    {
      menuText: `Rerun all ${failing.toLocaleString()} failed…`,
      emptyText: 'Rerun all failed (none failing)',
      count: failing,
      title: 'Rerun failed instances',
      body: `Rerun all ${failing.toLocaleString()} failing instances of ${taskName}, not only the ones loaded. This resets their failure counts and last-failure times.`,
      confirm: 'Rerun',
      busyText: 'Rerunning failed instances',
      color: 'blue',
      // The confirming moment, so instances that fail again after it are not rerun twice.
      call: () => rerunFailed(taskName, new Date()),
    },
    {
      menuText: 'Run all upcoming now…',
      emptyText: 'Run all upcoming now (nothing waiting)',
      count: runnable,
      title: 'Run all upcoming instances now',
      body: `Move every instance of ${taskName} that is due later to now, not only the ones loaded, so they run as soon as the scheduler picks them up. Instances already due are left as they are; they run anyway.`,
      confirm: 'Run all',
      busyText: 'Moving upcoming instances to now',
      color: 'blue',
      call: () => runAll(taskName),
    },
  ];

  const run = async (action: GroupAction) => {
    setConfirming(null);
    setBusy(action);
    try {
      const { rescheduled } = await action.call();
      toast({
        title: `Rescheduled ${rescheduled} instance${
          rescheduled === 1 ? '' : 's'
        }`,
        status: 'success',
        duration: 3000,
      });
      onDone();
    } catch (error) {
      if (error instanceof StillRunningError) {
        toast({ title: error.message, status: 'warning', duration: 8000 });
        onDone();
        return;
      }
      toast({
        title: error instanceof Error ? error.message : 'Action failed',
        status: 'error',
        duration: 5000,
      });
    } finally {
      setBusy(null);
    }
  };

  if (busy) {
    return <Busy text={busy.busyText} />;
  }

  return (
    <>
      <Menu placement="bottom-end">
        <MenuButton
          as={Button}
          size="sm"
          variant="outline"
          bgColor="white"
          rightIcon={<ChevronDownIcon />}
        >
          Group actions
        </MenuButton>
        <MenuList fontSize="sm">
          {actions.map((action) => (
            <MenuItem
              key={action.title}
              isDisabled={action.count === 0}
              color={
                action.count > 0 && action.color === 'red'
                  ? 'red.600'
                  : undefined
              }
              onClick={() => setConfirming(action)}
            >
              {action.count > 0 ? action.menuText : action.emptyText}
            </MenuItem>
          ))}
        </MenuList>
      </Menu>
      <AlertDialog
        isOpen={!!confirming}
        leastDestructiveRef={cancelRef}
        onClose={() => setConfirming(null)}
      >
        <AlertDialogOverlay>
          <AlertDialogContent>
            <AlertDialogHeader fontSize="lg" fontWeight="bold">
              {confirming?.title}
            </AlertDialogHeader>
            <AlertDialogBody>{confirming?.body}</AlertDialogBody>
            <AlertDialogFooter>
              <Button ref={cancelRef} onClick={() => setConfirming(null)}>
                Cancel
              </Button>
              <Button
                colorScheme={confirming?.color}
                ml={3}
                onClick={() => confirming && void run(confirming)}
              >
                {confirming?.confirm}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialogOverlay>
      </AlertDialog>
    </>
  );
};

// Large tasks take minutes; a moving bar and a clock show it is still working.
const Busy: React.FC<{ text: string }> = ({ text }) => {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(
      () => setSeconds(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, []);

  return (
    <Flex
      direction="column"
      gap={1}
      minW="14rem"
      role="status"
      title="Large tasks can take several minutes."
    >
      <Text fontSize="sm">
        {text}… {Math.floor(seconds / 60)}:
        {String(seconds % 60).padStart(2, '0')}
      </Text>
      <Progress size="xs" isIndeterminate borderRadius="sm" />
    </Flex>
  );
};
